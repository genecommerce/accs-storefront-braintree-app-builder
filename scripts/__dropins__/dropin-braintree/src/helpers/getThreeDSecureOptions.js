import { events } from '@dropins/tools/event-bus.js';
import getConfig from './getConfig.js';
import getCart from './getCart.js';

export default async function getThreeDSecureOptions() {
  const { braintree_oope: card } = await getConfig();
  if (!card?.threeds?.enable) return {};
  const cart = getCart();
  const checkout = events.lastPayload('checkout/updated') || events.lastPayload('checkout/initialized');
  const address = checkout?.billingAddress;
  const billingAddress = address ? {
    givenName: address.firstName,
    surname: address.lastName,
    phoneNumber: address.telephone,
    streetAddress: address.street?.[0],
    extendedAddress: address.street?.[1],
    locality: address.city,
    region: address.region?.code,
    postalCode: address.postCode,
    countryCodeAlpha2: address.country?.code,
  } : undefined;
  return {
    threeDSecure: {
      amount: cart.total.includingTax.value.toFixed(2),
      email: checkout?.email,
      billingAddress,
      challengeRequested: card.threeds.always_request
        || cart.total.includingTax.value >= Number(card.threeds.threshold),
    },
  };
}
