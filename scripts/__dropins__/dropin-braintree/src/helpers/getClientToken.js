import getConfig from './getConfig.js';
import { fetchPlaceholders } from '../../../../../scripts/commerce.js';

/**
 * @returns {Promise<string>}
 */
export default async () => {
  const config = await getConfig();

  if (!config.clientToken) {
    const placeholders = await fetchPlaceholders('placeholders/checkout.json');

    throw new Error(placeholders.Checkout?.ServerError?.unexpected || 'Payment configuration is unavailable. Please try again.');
  }

  return config.clientToken;
};
