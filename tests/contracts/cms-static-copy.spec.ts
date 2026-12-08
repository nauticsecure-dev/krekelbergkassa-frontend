import { test, expect } from '@playwright/test';
import { unsupportedStaticVariables } from '../../src/components/cms/static-copy';

test('static website fields reject tokens while template scopes remain intact', () => {
  for (const key of ['home.werf.p1', 'i18n.home.werf.p1', 'catalog.product.title', 'diensten/winterstalling.body']) {
    expect(unsupportedStaticVariables(key, 'Hallo {name}, {{boat}} :price %s')).toEqual(['{name}', '{{boat}}', ':price', '%s']);
    expect(unsupportedStaticVariables(key, '30 ton https://example.test:8080 10:30 20%')).toEqual([]);
  }
  expect(unsupportedStaticVariables('i18n.email.greeting', 'Hallo :name')).toEqual([]);
  expect(unsupportedStaticVariables('i18n.adminNew.impersonation.banner', '{name}')).toEqual([]);
});
