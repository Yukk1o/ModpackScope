"""The registry controls generated names independently of translated base assets."""
import gzip
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from zipfile import ZipFile

from recipe_graph.collection import resource_names as names
from recipe_graph.extensions import display_providers, enderio, forestry
from recipe_graph.reporting import display


class NameProviders(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.enterContext(patch.object(names, 'DATA_DIR', self.root))
        self.providers = dict(display_providers({'extensions': ['forestry', 'enderio']}))

    def test_registry_is_required_and_languages_are_independent(self):
        table = {'zh_cn': {'block.enderio.clear_glass': '玻璃', 'allele.forestry.bee_species.wild': '野生'},
                 'en_us': {'block.enderio.clear_glass': 'Glass', 'fluid.enderio.ink': 'Ink'}}
        ids = {'forestry:beech_fireproof_stripped_log', 'forestry:wild', 'enderio:clear_glass_a',
               'other:beech_log', 'forestry:pear_hanging_sign', 'enderio:fluid_ink_still'}
        self.assertEqual(names.lookup(table, ids), {'zh_cn': {}, 'en_us': {}})
        rows = names.lookup(table, ids, providers=self.providers)
        self.assertEqual(rows['zh_cn']['forestry:wild'], '野生')
        self.assertEqual(rows['zh_cn']['forestry:beech_fireproof_stripped_log'], '抗燃去皮山毛榉原木')
        self.assertEqual(rows['en_us']['forestry:beech_fireproof_stripped_log'], 'Fireproof Stripped Beech Log')
        self.assertEqual(rows['en_us']['forestry:pear_hanging_sign'], 'Pear Hanging Sign')
        self.assertEqual(rows['en_us']['enderio:clear_glass_a'], 'Glass [A]')
        self.assertEqual(rows['en_us']['enderio:fluid_ink_still'], 'Ink')
        self.assertNotIn('other:beech_log', rows['zh_cn'])
        self.assertNotIn('forestry:wild', rows['en_us'])

    def test_exact_translation_and_resource_override_win(self):
        table = {'block.enderio.fused_quartz_d_red': 'Red', 'block.enderio.fused_quartz_dna_red': 'Exact'}
        self.assertEqual(names.translate(table, 'enderio:fused_quartz_dna_red', lang='en_us', providers=self.providers), 'Exact')
        self.assertEqual(enderio.translate_name(table, 'fused_quartz_dna_red', 'en_us'), 'Red [NA]')
        path = self.root / 'snapshot.gz'
        path.write_bytes(gzip.compress(b'{"zh_cn": {}, "en_us": {}}'))
        folder = self.root / 'demo/lang'
        folder.mkdir(parents=True)
        (folder / 'zh_cn.json').write_text('{"allele.forestry.tree_species.beech":"覆写"}', 'utf8')
        table = names.catalog(path, self.root, providers=self.providers)
        self.assertEqual(names.lookup(table, {'forestry:beech_door'}, providers=self.providers)['zh_cn']['forestry:beech_door'], '覆写木门')
        self.assertEqual(names.catalog(path, self.root)['zh_cn'], {})

    def test_snapshot_reads_prefixes_only_for_an_installed_provider(self):
        jar_dir = self.root / 'jars'
        jar_dir.mkdir()
        client = self.root / 'client.jar'
        with ZipFile(client, 'w'):
            pass
        index = self.root / 'indexes/test.json'
        index.parent.mkdir()
        index.write_text('{"objects":{"minecraft/lang/zh_cn.json":{"hash":"aaaa"}}}', 'utf8')
        asset = self.root / 'objects/aa/aaaa'
        asset.parent.mkdir(parents=True)
        asset.write_text('{}', 'utf8')
        key = 'allele.forestry.tree_species.beech'
        with ZipFile(jar_dir / 'a.jar', 'w') as jar:
            jar.writestr('assets/demo/lang/en_us.json', json.dumps({key: 'Beech'}))
        self.assertNotIn(key, names.snapshot(jar_dir, client, index)['en_us'])
        with ZipFile(jar_dir / 'z.jar', 'w') as jar:
            jar.writestr('META-INF/neoforge.mods.toml', '[[mods]]\nmodId="forestry"')
        self.assertEqual(names.snapshot(jar_dir, client, index)['en_us'][key], 'Beech')

    def test_terms_are_scoped_and_variants_stay_out_of_the_loader(self):
        self.assertEqual(display.build({'health': {'extensions': []}})['en_us']['terms'], {})
        terms = display.build({'health': {'extensions': ['modernfoundry']}})['en_us']['terms']
        self.assertIn('oreRate', terms['processKeys'])
        self.assertNotIn('tier', terms['processKeys'])
        self.assertNotRegex(Path(names.__file__).read_text('utf8'), r'forestry|enderio|clear_glass|TREE|WOOD')
        words = forestry.wood_names()
        for group in ('wood', 'trees'):
            self.assertEqual(set(words['zh_cn'][group]), set(words['en_us'][group]))
