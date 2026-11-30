import createPaymentMethod from '../../helpers/createPaymentMethod.js';
import getCart from '../../helpers/getCart.js';
import getConfig from '../../helpers/getConfig.js';

const getPaymentOptions = async (clientToken) => {
  const cart = getCart();
  const { braintree_paypal_oope: braintreePayPal } = await getConfig();

  const options = {
    authorization: clientToken,
    card: false,
    dataCollector: true,
    paypal: {
      flow: 'checkout',
      amount: cart.total.includingTax.value,
      currency: cart.total.includingTax.currency,
      commit: true,
      buttonStyle: {
        size: 'responsive',
      },
    },
  };

  if (braintreePayPal.creditEnable) {
    options.paypalCredit = {
      flow: 'checkout',
      amount: cart.total.includingTax.value,
      currency: cart.total.includingTax.currency,
      buttonStyle: {
        size: 'responsive',
      },
      commit: true,
    };
  }

  return options;
};

export default createPaymentMethod({
  code: 'braintree_paypal_oope',
  wallet: true,
  getOptions: getPaymentOptions,
});
