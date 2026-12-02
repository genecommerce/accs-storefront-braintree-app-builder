import { getConfigValue } from '@dropins/tools/lib/aem/configs.js';
import { fetchPlaceholders } from '../../../../../scripts/commerce.js';

let request;

/**
 * @returns {Promise<object>}
 */
export default async () => {
  if (request) {
    return request;
  }

  const braintreeEndpoint = await getConfigValue('commerce-braintree-config-endpoint');
  if (!braintreeEndpoint) throw new Error('Braintree is not configured for this storefront.');
  const baseCurrency = await getConfigValue('analytics.base-currency-code');
  if (!baseCurrency) throw new Error('Configure analytics.base-currency-code before loading Braintree.');
  const configUrl = new URL(braintreeEndpoint, window.location.origin);
  configUrl.searchParams.set('baseCurrency', baseCurrency);
  const placeholders = await fetchPlaceholders('placeholders/checkout.json');

  request = fetch(configUrl.href)
    .then((response) => {
      if (!response.ok) {
        throw new Error(placeholders.Checkout?.ServerError?.unexpected || 'Could not load payment configuration. Please try again.');
      }

      return response;
    })
    .then((response) => response.json())
    .catch((error) => {
      request = undefined;
      throw error;
    });

  return request;
};
