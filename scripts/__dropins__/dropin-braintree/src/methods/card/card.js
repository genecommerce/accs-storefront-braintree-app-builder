import createPaymentMethod from '../../helpers/createPaymentMethod.js';
import getCart from '../../helpers/getCart.js';
import getConfig from '../../helpers/getConfig.js';
import getThreeDSecureOptions from '../../helpers/getThreeDSecureOptions.js';

const getPaymentOptions = async (clientToken) => {
  const cart = getCart();
  const { braintree_oope: braintree } = await getConfig();

  const options = {
    authorization: clientToken,
    dataCollector: true,
  };

  if (braintree.threeds.enable) {
    options.threeDSecure = {
      amount: cart.total.includingTax.value.toString(),
    };
  }

  return options;
};

export default createPaymentMethod({
  code: 'braintree_oope',
  wallet: false,
  getOptions: getPaymentOptions,
  getRequestOptions: getThreeDSecureOptions,
});
