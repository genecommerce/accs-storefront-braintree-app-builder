import createPaymentMethod from '../../helpers/createPaymentMethod.js';
import getCart from '../../helpers/getCart.js';
import getConfig from '../../helpers/getConfig.js';
import getThreeDSecureOptions from '../../helpers/getThreeDSecureOptions.js';

const getPaymentOptions = async (clientToken) => {
  const cart = getCart();
  const {
    braintree_oope: braintree,
    braintree_googlepay_oope: braintreeGooglePay,
  } = await getConfig();

  const options = {
    authorization: clientToken,
    card: false,
    dataCollector: true,
    googlePay: {
      merchantId: braintreeGooglePay.merchantId,
      googlePayVersion: 2,
      transactionInfo: {
        currencyCode: cart.total.includingTax.currency,
        totalPriceStatus: 'FINAL',
        totalPrice: cart.total.includingTax.value.toString(),
      },
      allowedPaymentMethods: [{
        type: 'CARD',
        parameters: {
          allowedAuthMethods: ['PAN_ONLY', 'CRYPTOGRAM_3DS'],
          allowedCardNetworks: braintreeGooglePay.acceptedCards,
          billingAddressRequired: true,
          billingAddressParameters: {
            format: 'FULL',
            phoneNumberRequired: true,
          },
        },
      }],
      button: {
        buttonColor: braintreeGooglePay.buttonColor,
        buttonSizeMode: 'fill',
        onClick: () => {},
      },
    },
  };

  if (braintree.threeds.enable) {
    options.threeDSecure = {
      amount: cart.total.includingTax.value.toString(),
    };
  }

  return options;
};

export default createPaymentMethod({
  code: 'braintree_googlepay_oope',
  wallet: true,
  getOptions: getPaymentOptions,
  getRequestOptions: getThreeDSecureOptions,
});
