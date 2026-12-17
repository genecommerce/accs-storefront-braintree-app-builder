import { CORE_FETCH_GRAPHQL } from '../../../../../scripts/commerce.js';

const query = `
  query BraintreeStoreCurrency {
    storeConfig {
      base_currency_code
    }
  }
`;

const requests = new Map();

export default function getBaseCurrency() {
  const { fetchGraphQl, getConfig } = CORE_FETCH_GRAPHQL.getMethods();
  const { endpoint, fetchGraphQlHeaders } = getConfig();
  const store = Object.entries(fetchGraphQlHeaders)
    .find(([header]) => header.toLowerCase() === 'store')?.[1];
  const key = JSON.stringify([endpoint, store]);

  if (!requests.has(key)) {
    const request = fetchGraphQl(query, { method: 'GET' })
      .then(({ data, errors }) => {
        const currency = data?.storeConfig?.base_currency_code;
        if (errors?.length || !/^[A-Z]{3}$/.test(currency || '')) {
          throw new Error('Could not read the Commerce base currency.');
        }
        return currency;
      })
      .catch((error) => {
        requests.delete(key);
        throw error;
      });
    requests.set(key, request);
  }

  return requests.get(key);
}
