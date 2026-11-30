// eslint-disable-next-line import/no-unresolved
import 'https://js.braintreegateway.com/web/dropin/1.48.0/js/dropin.min.js';
import { events } from '@dropins/tools/event-bus.js';
import getConfig from './helpers/getConfig.js';
import {
  card, applepay, googlepay, paypal, venmo,
} from './methods/index.js';

const methods = {
  braintree_oope: { method: card, settings: 'braintree_oope', wallet: false },
  braintree_applepay_oope: { method: applepay, settings: 'braintree_applepay_oope', wallet: true },
  braintree_googlepay_oope: { method: googlepay, settings: 'braintree_googlepay_oope', wallet: true },
  braintree_paypal_oope: { method: paypal, settings: 'braintree_paypal_oope', wallet: true },
  braintree_venmo_oope: { method: venmo, settings: 'braintree_venmo_oope', wallet: true },
};

/** Configure Braintree methods for the Checkout Methods slot. */
export default async function initializeBraintree({ validate, submit }) {
  // Config failure disables Braintree while keeping other configured payments usable.
  let config;
  try {
    config = await getConfig();
  } catch (error) {
    console.error(error);
    config = {};
  }
  return {
    methods: Object.fromEntries(
      Object.entries(methods).map(([code, { method, settings }]) => [code, {
        autoSync: false,
        enabled: config[settings]?.enable === true,
        render: (ctx) => method.handler(ctx, { validate, submit }),
      }]),
    ),
    methodCodes: Object.keys(methods),
    isWallet: (code) => methods[code]?.wallet === true,
    onSelectionChange: ({ code }) => events.emit('braintree/selection', { code }),
    onPlaceOrder: ({ cartId, code }) => methods[code].method.placeOrder({ cartId }),
  };
}
