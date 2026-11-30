/* eslint-env node */
/* eslint-disable import/extensions, import/no-unresolved, no-restricted-syntax */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const vm = require('node:vm');
const { parse, visit } = require('graphql');

async function load(file) {
  const module = new vm.SourceTextModule(await readFile(file, 'utf8'));
  await module.link(() => { throw new Error('Unexpected module dependency'); });
  await module.evaluate();
  return module.namespace;
}

const adapter = load('scripts/order-schema-compatibility.js');

test('installed Order 4 fragments parse after removing unsupported fields', async () => {
  const { adaptOrderRequest } = await adapter;
  const fragments = await load('node_modules/@dropins/storefront-order/fragments.js');
  let checked = 0;
  for (const fragment of Object.values(fragments)) {
    if (!/grand_total_excl_tax|admin_assisted_order|free_gift_label/.test(fragment)) continue;
    const variables = { comment: 'admin_assisted_order grand_total_excl_tax { value currency }' };
    const result = adaptOrderRequest({ body: JSON.stringify({ query: fragment, variables }) });
    const body = JSON.parse(result.body);
    assert.deepEqual(body.variables, variables);
    visit(parse(body.query), {
      Field(node) {
        assert.ok(!['grand_total_excl_tax', 'admin_assisted_order', 'free_gift_label'].includes(node.name.value));
      },
    });
    checked += 1;
  }
  assert.ok(checked >= 3);
});

test('preserves shipping and discounts when deriving the tax-exclusive grand total', async () => {
  const { adaptOrderResponse } = await adapter;
  const total = {
    grand_total: { value: 107.53, currency: 'USD' },
    total_tax: { value: 7.53, currency: 'USD' },
    subtotal_excl_tax: { value: 90, currency: 'USD' },
  };
  const response = { data: { orders: [{ total }] } };
  const result = adaptOrderResponse({}, response);
  assert.equal(result.data.orders[0].total.grand_total_excl_tax.value, 100);
  assert.equal(result.data.orders[0].total.grand_total_excl_tax.currency, 'USD');
  assert.equal(response.data.orders[0].total.grand_total_excl_tax, undefined);
});

test('retains server totals and errors and does not combine different currencies', async () => {
  const { adaptOrderResponse } = await adapter;
  const total = {
    grand_total: { value: 100, currency: 'USD' },
    total_tax: { value: 10, currency: 'GBP' },
  };
  const response = { data: { total }, errors: [{ message: 'Backend rejected the order' }] };
  assert.equal(adaptOrderResponse({}, response).data.total.grand_total_excl_tax, undefined);
  total.grand_total_excl_tax = { value: 92, currency: 'USD' };
  const result = adaptOrderResponse({}, response);
  assert.equal(result.data.total.grand_total_excl_tax.value, 92);
  assert.deepEqual(result.errors, response.errors);
});

test('registers public hooks once per GraphQL instance', async () => {
  const { default: configure } = await adapter;
  let hooks = 0;
  const graphql = { addBeforeHook: () => { hooks += 1; }, addAfterHook: () => { hooks += 1; } };
  configure(graphql);
  configure(graphql);
  assert.equal(hooks, 2);
});
