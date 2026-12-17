"""Guard the bilingual offline interface, including the background asset reader."""
import json
import re
import unittest

from recipe_graph.checks import first_copy, regression
from recipe_graph.paths import TOOL_DIR, WEB_DIR
from recipe_graph.runtime.runtime_diff import RESOLUTIONS


class LanguageTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.zh, cls.en = [json.loads((WEB_DIR / 'i18n' / f'{lang}.json').read_text('utf8'))
                          for lang in ('zh_cn', 'en_us')]

    def test_equal_keys_and_arguments(self):
        self.assertSetEqual(set(self.en), set(self.zh))
        for key, original in self.zh.items():
            translated = self.en[key]
            with self.subTest(key=key):
                self.assertTrue(original and translated)
                self.assertEqual(sorted(re.findall(r'\{\d+\}', original)), sorted(re.findall(r'\{\d+\}', translated)))
                if key != 'app.nextLanguage':
                    self.assertNotRegex(translated, r'[\u4e00-\u9fff]')

    def test_templates_only_reference_known_messages(self):
        keys = set()
        for path in WEB_DIR.iterdir():
            if path.suffix not in ('.js', '.html', '.css'):
                continue
            text = path.read_text('utf8')
            with self.subTest(file=path.name):
                self.assertNotRegex(text, r'[\u4e00-\u9fff]')
            keys.update(re.findall(r'''(?:\btr\(|data-i18n(?:-[\w-]+)?=)['"]([\w.]+)['"]''', text))
            keys.update(re.findall(r'''['"](assetIndex\.\w+)['"]''', text))
        self.assertFalse(keys - self.zh.keys(), sorted(keys - self.zh.keys()))

    def test_serialized_vocabulary(self):
        catalog = json.loads((TOOL_DIR / 'recipe_graph/reporting/vocabulary.json').read_text('utf8'))
        keys = set(catalog['assetTypes'].values())
        for group in catalog['groups'].values():
            keys.update(group.values())
        pages = {p['id'] for p in catalog['pages']}
        self.assertEqual(len(pages), len(catalog['pages']))
        self.assertTrue(set(catalog['sections'].values()) <= pages)
        for page in catalog['pages']:
            keys.add(page['title'])
            if 'heading' in page:
                keys.add(page['heading'])
        self.assertFalse(keys - self.zh.keys(), sorted(keys - self.zh.keys()))
        for file in WEB_DIR.iterdir():
            if file.suffix in ('.js', '.html'):
                self.assertNotRegex(file.read_text('utf8'), r'translatedMap|\boreRate\b|\bconsumedCast\b')

    def test_diagnostic_vocabulary(self):
        translated = {v for k, v in self.zh.items() if k.startswith('diagnostic.')}
        for labels in (first_copy.SCAN_LABELS, regression.LABELS, RESOLUTIONS):
            self.assertFalse(set(labels.values()) - translated, labels)
