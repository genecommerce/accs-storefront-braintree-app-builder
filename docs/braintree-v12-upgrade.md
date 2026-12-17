# v12 Braintree upgrade

The review checkouts are siblings under `.upgrade-v12/`: `accs-storefront-braintree-app-builder` (branch `v12`) and `dropin-braintree` (branch `upgrade/boilerplate-v12`). Original checkouts remain available. The storefront is based on local `aem-boilerplate-commerce` v12 commit `f1bf49a82bbd752b941cde19660f6ceae84ecf17`, retaining this site's configuration/content source and Braintree integration.

## Install dependencies

Use Node 24 (CI) or Node 22.14+ (tested). Install dependencies and refresh the vendored drop-ins:

```sh
npm ci
npm run install:dropins
```

The storefront uses the Commerce and Braintree endpoints in `config.json`.

## Local Braintree config proxy

Run `npm start` to serve the storefront on <http://localhost:3000> with an internal AEM server on port 3001. The local server rewrites the served `/config.json` so the Braintree config endpoint is `/__local-braintree/config`. It forwards that request to the HTTPS endpoint in the repository's `config.json`, preserving `baseCurrency` and existing endpoint parameters. Requests contain no forwarded browser cookies or authorization headers. The server binds to loopback and accepts only GET for the payment route.

The repository configuration keeps its hosted endpoint. The local proxy tooling is excluded from EDS deployment by `.hlxignore`. `npm run start:aem` runs the standard AEM CLI without the proxy. `LOCAL_STOREFRONT_PORT` can change the public port; AEM uses the next port.

If an existing browser tab still uses the remote config URL, clear just its cached storefront configuration once and reload:

```js
sessionStorage.removeItem('config');
location.reload();
```

## Compatibility decisions

- Cart **3.4.1** and Checkout **3.5.0** are the latest stable releases verified on npm and match the v12 baseline.
- The corrected Core endpoint is `https://na1-sandbox.api.commerce.adobe.com/MdayE2CeJkJit9WpukRC8q/graphql`. Introspection confirmed support for the free-gift and salability fields used by these versions, plus Order 4's `admin_assisted_order`, `free_gift_label`, and `grand_total_excl_tax` fields.
- The previous compatibility pins and Order schema adapter applied to the old edge-sandbox endpoint. They have been removed; native Order data is now used.
- `commerce-payment-services-enabled: false` keeps the separate Adobe Payment Services SDK and its card option disabled for this Braintree storefront.
- Other package versions and the interface follow v12. Keep the upstream GraphQL build overrides for ACCS downloadable-item support.

## Braintree package and release

beta.9 is prepared, **not published**. The storefront installs the packed archive at `vendor/genecommerce-dropin-braintree-0.0.1-beta.9.tgz` so `npm ci` does not depend on a sibling checkout or unpublished registry version. `.hlxignore` prevents serving this archive.

After editing the package, run its lint/tests and `npm pack`, replace that archive, refresh its lockfile integrity with npm, and re-run `npm run install:dropins`. Confirm the lockfile actually contains the new archive integrity: npm can retain the old integrity when an archive is replaced under the same name. The package's source and archive must ship together. Once beta.9 is published, switch the dependency to exact `0.0.1-beta.9`, regenerate the lockfile, re-vendor, and remove the local archive.

The checkout awaits the nonce/device-data payment save before calling Order's public placeOrder API. Wallet authorization calls the same validation/submission path. The host hides PlaceOrder through its public `active` prop for wallets. Payment instances and event subscriptions are torn down when switching methods or after order/reset events. Slot rendering returns before SDK initialization completes, allowing hosted-field iframes to mount.

## Validation and release gates

After correcting the endpoint, all 37 vendored GraphQL definitions from Cart (8), Checkout (12), and Order (17) validated against its live schema without errors. Both repositories pass lint and all ten Braintree payment regression tests pass with the updated dependency versions. This validates schema compatibility and code checks; it does not verify a completed payment against the corrected endpoint.

`npm run lint` covers the frontend; the Braintree package has its own lint and ten payment regression tests. A clean install and explicit vendoring are required in CI.

Earlier browser validation against the old edge-sandbox endpoint reached guest checkout with addresses, shipping, cart totals, all five Braintree methods, and real card hosted fields. Card nonce generation, 3DS, and payment persistence reached order submission. The hosted backend then returned **"Unable to place order: A server error stopped your order from being placed. Please try to place your order again"**. No successful order, invoice, or transaction has been verified for this upgrade. The earlier order error has not been retested against the corrected endpoint. Before release, repeat successful/declined card orders, status/invoice checks, authenticated checkout, and wallet authorization/cancellation before release. Test doubles are not live transaction verification.

Apple Pay reports an eligible-device/browser warning in this browser. Wallet buttons/SDK initialization can be checked locally, but live authorization needs suitable HTTPS/domain registration, gateway configuration, buyer accounts and devices. The Braintree README contains the integration API and release checklist.
