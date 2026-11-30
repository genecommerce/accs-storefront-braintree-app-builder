import createPaymentMethod from '../../helpers/createPaymentMethod.js';

export default createPaymentMethod({
  code: 'braintree_venmo_oope',
  wallet: true,
  getOptions: async (authorization) => ({
    authorization,
    card: false,
    venmo: { allowDesktop: true },
  }),
});
