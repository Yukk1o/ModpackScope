"""A structure provider owns the layout, bindings, constraints and evidence text."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch
from zipfile import ZipFile

from recipe_graph.checks.progression import reachable
from recipe_graph.collection.structures import extract
from recipe_graph.extensions import immersiveengineering as ie, mmcr
from recipe_graph.graph import structures
from recipe_graph.graph.routes import index_graph
from recipe_graph.paths import TOOL_DIR
from recipe_graph.reporting import display
from recipe_graph.runtime.graph_diff import world


MACHINE = '''MMCREvents.server(event => {
  event.createStructure('demo:press')
    .pattern(['CHH'])
    .set('H', api.anyOf(api.block('demo:case'), api.anyOfEnergyInput()))
    .controller('C')
    .portRequirements(api.portRequirements({energy_input_hatch: [1, 2]}))
    .build()
})'''


def recipe(typ, rid='x'):
    return dict(id=rid, type=typ, inputs=[], outputs=['demo:result'])


def raw(pool='demo:press', io='input'):
    return dict(id='x', type='mmcr:machine_recipe', json=dict(recipe_pool=pool, requirements=[
        dict(type='minecraft:fluid', io=io)]))


class Buildings(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.cache = self.root / 'fake.json'
        self.cache.write_text(json.dumps({name: [[[part]]] for name, part in (
            ('arcfurnace', 'demo:frame'), ('blast_furnace', 'demo:brick'),
            ('improved_blast_furnace', 'demo:alloy'), ('assembler', 'minecraft:bedrock'))}), 'utf8')
        folder = self.root / 'server_scripts' / 'subdir'
        folder.mkdir(parents=True)
        (folder / 'one.js').write_text(MACHINE, 'utf8')
        self.enterContext(patch.multiple(structures, CACHE=self.cache, KUBE=self.root))
        self.enterContext(patch.object(mmcr, 'OPTIONS', {'fluidPorts': {'demo:press'}}))

    def test_no_enabled_provider(self):
        rows = [recipe('mmcr:machine_recipe')]
        self.assertEqual(structures.attach(rows, [raw()], {})['structures'], {})
        self.assertFalse(rows[0]['inputs'])
        self.assertFalse(display.build(dict(health=dict(extensions=[])))['en_us']['slotHints'])

    def test_other_provider_can_define_a_machine(self):
        def load(out, *args):
            out['test:tool'] = {'layers': [[['test:block', 'test:block']]]}
        provider = SimpleNamespace(structures=load, structure_use=lambda *args: structures.StructureUse('test:tool'))
        rows = [recipe('test:cut')]
        structures.attach(rows, [], {'test': provider})
        self.assertEqual(rows[0]['inputs'][0]['alts'], ['@built/test:tool'])
        self.assertEqual(rows[1]['inputs'][0]['count'], 2)
        with self.assertRaisesRegex(ValueError, 'test:tool'):
            structures.catalog({'test': provider, 'other': provider})

    def test_templates_only_from_declared_provider(self):
        def write_jar(mod):
            with ZipFile(self.root / 'a.jar', 'w') as jar:
                jar.writestr('META-INF/neoforge.mods.toml', f'[[mods]]\nmodId="{mod}"\n')
                jar.writestr('data/immersiveengineering/structure/multiblocks/press.nbt', b'fixture')
        write_jar('other')
        with self.assertRaises(ValueError):
            extract(self.root)
        write_jar('immersiveengineering')
        with patch('recipe_graph.collection.structures.template', return_value=[[['demo:a']]]) as reader:
            self.assertEqual(extract(self.root), {'press': [[['demo:a']]]})
            reader.assert_called_once_with(b'fixture')

    def test_engineering_formation_rules(self):
        rows = [recipe('immersiveengineering:arc_furnace'), recipe('immersiveengineering:blast_furnace', 'b')]
        catalog = structures.attach(rows, [], {'immersiveengineering': ie})['structures']
        self.assertNotIn('demo:press', catalog)
        self.assertEqual(rows[0]['structure'], 'immersiveengineering:arcfurnace')
        self.assertEqual(rows[1]['inputs'][0]['alts'], ['@built/immersiveengineering:blast_furnace',
                                                       '@built/immersiveengineering:improved_blast_furnace'])
        self.assertTrue(catalog['immersiveengineering:assembler']['disabled'])
        self.assertEqual(rows[-1]['inputs'][0]['alts'], [])
        self.assertEqual(rows[-1]['inputs'][-1]['alts'], ['immersiveengineering:hammer'])
        text = display.build(dict(health=dict(extensions=['immersiveengineering']), structures=catalog))
        self.assertFalse(text['en_us']['slotHints'])
        self.assertIn('bedrock', text['en_us']['buildings']['immersiveengineering:assembler'][0]['text'])
        self.assertNotIn('@port/energy_input_hatch', text['zh_cn']['labels'])

    def test_machine_requires_complete_layout_and_extra_slot(self):
        energy, fluid = 'mmcr:extended_energy_input_hatch', 'mmcr:fluid_input_hatch'
        rows = [recipe('mmcr:machine_recipe'), dict(id='ports', type='demo:craft',
                inputs=[dict(alts=['demo:locked'])], outputs=[energy, fluid, 'other:fluid_input_hatch'])]
        report = structures.attach(rows, [raw()], {'mmcr': mmcr})
        self.assertEqual(set(report['structures']), {'demo:press'})
        machine = report['structures']['demo:press']
        self.assertEqual(machine['parts'], {'@port/energy_input_hatch': 1, 'mmcr:press_controller': 1, 'demo:case': 1})
        self.assertEqual(machine['extraUses'], {'@port/fluid_input_hatch': ['x']})
        self.assertEqual(rows[0]['inputs'][1]['alts'], [fluid])
        self.assertTrue(rows[0]['inputs'][1]['machine'])
        _, consumers = index_graph(rows)
        roots = {'mmcr:press_controller', 'demo:case', energy, fluid}
        for part in roots:
            self.assertNotIn('demo:result', reachable(roots - {part}, set(), consumers))
        self.assertIn('demo:result', reachable(roots, set(), consumers))
        self.assertEqual(machine['limits']['@port/energy_input_hatch'], [1, 2])
        text = display.build(dict(health=dict(extensions=['mmcr']), structures=report['structures']))
        self.assertIn('Energy input hatch', text['en_us']['labels'].values())
        self.assertEqual(text['zh_cn']['labels']['@port/energy_input_hatch'], '能量输入仓')
        self.assertEqual(len(text['en_us']['buildings']['demo:press']), 2)
        doc = dict(report, diagnostics=dict(solver=dict(roots=[], gates={})))
        compared = world(doc, {'x': 'canonical'})['structures']['demo:press']
        self.assertEqual(compared['extraUses']['@port/fluid_input_hatch'], ['canonical'])
        self.assertEqual(machine['uses'], ['x'])

    def test_no_additional_slot_for_outputs_or_other_packs(self):
        for io, options in [('output', mmcr.OPTIONS), ('input', {})]:
            with patch.object(mmcr, 'OPTIONS', options):
                rows = [recipe('mmcr:machine_recipe')]
                structures.attach(rows, [raw(io=io)], {'mmcr': mmcr, 'immersiveengineering': ie})
                self.assertEqual(len(rows[0]['inputs']), 1)

    def test_missing_template_does_not_unlock_machine(self):
        rows = [recipe('mmcr:machine_recipe')]
        report = structures.attach(rows, [raw('missing:press')], {'mmcr': mmcr})
        self.assertEqual(report['unmappedStructures'], {'missing:press': 1})
        self.assertEqual(rows[0]['inputs'][0]['alts'], [])

    def test_provider_boundary(self):
        files = [*TOOL_DIR.joinpath('web').rglob('*'), TOOL_DIR / 'js/kubejs_shim.js',
                 TOOL_DIR / 'recipe_graph/graph/structures.py', TOOL_DIR / 'recipe_graph/collection/structures.py',
                 TOOL_DIR / 'recipe_graph/runtime/graph_diff.py', TOOL_DIR / 'recipe_graph/adapters/__init__.py']
        for file in files:
            if file.is_file():
                with self.subTest(file=file.name):
                    self.assertNotRegex(file.read_text('utf8').lower(),
                                        r'mmcr|recipe_pool|fluidinputrecipes|@port/|input_hatch|item_input_bus')
