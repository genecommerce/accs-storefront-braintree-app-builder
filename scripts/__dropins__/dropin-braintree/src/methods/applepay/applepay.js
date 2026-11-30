import createPaymentMethod from '../../helpers/createPaymentMethod.js';
import getCart from '../../helpers/getCart.js';
import getConfig from '../../helpers/getConfig.js';

const loadApplePaySdk = () => {
  if (window.customElements?.get('apple-pay-button')) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement('script');

    script.src = 'https://applepay.cdn-apple.com/jsapi/v1.3.3/apple-pay-sdk.js';
    script.onload = resolve;
    script.onerror = () => reject(new Error('Unable to load Apple Pay.'));
    document.head.appendChild(script);
  });
};

const canApplePayMakePayments = () => {
  try {
    const canMakePayments = window.ApplePaySession?.canMakePayments?.();

    if (!canMakePayments) {
      throw new Error();
    }
  } catch (error) {
    console.warn(error);
    throw new Error('You are unable to make payments through Apple Pay, please try an alternative payment method.');
  }
};

const getPaymentOptions = async (clientToken) => {
  await loadApplePaySdk();
  canApplePayMakePayments();
  const cart = getCart();
  const { braintree_applepay_oope: braintreeApplePay } = await getConfig();

  if (!braintreeApplePay.merchantName?.trim()) throw new Error('Configure the Apple Pay merchant name before using this method.');

  const options = {
    authorization: clientToken,
    card: false,
    dataCollector: true,
    applePay: {
      buttonStyle: braintreeApplePay.buttonStyle || 'black',
      displayName: braintreeApplePay.merchantName,
      paymentRequest: {
        total: {
          label: braintreeApplePay.merchantName,
          amount: cart.total.includingTax.value.toString(),
        },
      },
    },
  };

  return options;
};

export default createPaymentMethod({
  code: 'braintree_applepay_oope',
  wallet: true,
  getOptions: getPaymentOptions,
});
