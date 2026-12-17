import { getConfigValue } from '@dropins/tools/lib/aem/configs.js';
import { fetchPlaceholders } from '../../../../../scripts/commerce.js';
import getBaseCurrency from './getBaseCurrency.js';

const requests = new Map();

/**
 * @returns {Promise<object>}
 */
export default async () => {
  const braintreeEndpoint = await getConfigValue('commerce-braintree-config-endpoint');
  if (!braintreeEndpoint) throw new Error('Braintree is not configured for this storefront.');
  const configUrl = new URL(braintreeEndpoint, window.location.origin);
  const placeholders = await fetchPlaceholders('placeholders/checkout.json');
  const configError = () => new Error(placeholders.Checkout?.ServerError?.unexpected
    || 'Could not load payment configuration. Please try again.');
  configUrl.searchParams.set('baseCurrency', await getBaseCurrency().catch(() => {
    throw configError();
  }));
  const url = configUrl.href;

  if (!requests.has(url)) {
    const request = fetch(url)
      .then((response) => {
        if (!response.ok) throw configError();
        return response.json();
      })
      .catch((error) => {
        requests.delete(url);
        throw error;
      });
    requests.set(url, request);
  }

  return requests.get(url);
};
