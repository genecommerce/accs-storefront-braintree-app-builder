// The hosted sandbox predates these Order 4 fields. Keep this opt-in adapter
// on the public FetchGraphQL hooks, so the Adobe package remains unchanged.
const configured = new WeakSet();

export function adaptOrderRequest(request) {
  if (typeof request.body !== 'string') return request;
  const body = JSON.parse(request.body);
  if (typeof body.query !== 'string'
    || !/grand_total_excl_tax|admin_assisted_order|free_gift_label/.test(body.query)) return request;
  // Match only the SDK's standalone selection lines, never variables or input values.
  body.query = body.query
    .replace(/^\s*(?:admin_assisted_order|free_gift_label)\s*$/gm, '')
    .replace(/^\s*grand_total_excl_tax\s*\{\s*value\s*currency\s*\}/gm, '');
  return { ...request, body: JSON.stringify(body) };
}

export function adaptOrderResponse(_request, response) {
  const visit = (value) => {
    if (!value || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map(visit);
    const next = Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, visit(child)]),
    );
    const { grand_total: grand, total_tax: tax } = next;
    if (!next.grand_total_excl_tax && grand && tax && grand.currency === tax.currency
      && Number.isFinite(grand.value) && Number.isFinite(tax.value)) {
      next.grand_total_excl_tax = {
        value: Number((grand.value - tax.value).toFixed(6)),
        currency: grand.currency,
      };
    }
    return next;
  };
  return { ...response, data: visit(response.data) };
}

export default function configureLegacyOrderSchema(graphql) {
  if (configured.has(graphql)) return;
  graphql.addBeforeHook(adaptOrderRequest);
  graphql.addAfterHook(adaptOrderResponse);
  configured.add(graphql);
}
