# v12 Braintree upgrade

The review checkouts are siblings under `.upgrade-v12/`: `accs-storefront-braintree-app-builder` (branch `v12`) and `dropin-braintree` (branch `upgrade/boilerplate-v12`). Original checkouts remain available. The storefront is based on local `aem-boilerplate-commerce` v12 commit `f1bf49a82bbd752b941cde19660f6ceae84ecf17`, retaining this site's configuration/content source and Braintree integration.

## Install dependencies

Use Node 24 (CI) or Node 22.14+ (tested). Install dependencies and refresh the vendored drop-ins:

```sh
npm ci
npm run install:dropins
```

The storefront uses the Commerce and Braintree endpoints in `config.json`.

## Compatibility decisions

- Cart is pinned to **3.3.1**, the newest stable release inspected without the sandbox's missing `is_salable`, `is_free_gift`, and `has_available_free_gifts` fields. Cart 3.4.0 and 3.4.1 request them.
- Checkout is pinned to **3.3.1**; 3.4.0 and 3.5.0 also request `has_available_free_gifts`. Version 3.3.1 supports the documented Methods slot, `autoSync`, `onSelectionChange`, and PlaceOrder APIs used here.
- Order remains **4.1.1**. No inspected Order 3 or 4 release avoids all the sandbox's missing fields. `commerce-legacy-order-schema: true` enables a narrow adapter on the public Core FetchGraphQL hooks. It omits `admin_assisted_order`, `free_gift_label`, and `grand_total_excl_tax` selection lines and derives the last value from `grand_total - total_tax` in the same currency. Admin-assisted metadata and free-gift labels are unavailable in this backend. Remove the flag after upgrading its schema. Adobe's package files remain unchanged.
- `commerce-payment-services-enabled: false` disables the separate Adobe Payment Services SDK and its card option. This site uses Braintree. The current Payment Services SDK also requests unsupported backend configuration fields. Enable this separately only when its backend is compatible.
- Other package versions and the interface follow v12. Keep the upstream GraphQL build overrides for ACCS downloadable-item support.

## Braintree package and release

beta.9 is prepared, **not published**. The storefront installs the packed archive at `vendor/genecommerce-dropin-braintree-0.0.1-beta.9.tgz` so `npm ci` does not depend on a sibling checkout or unpublished registry version. `.hlxignore` prevents serving this archive.

After editing the package, run its lint/tests and `npm pack`, replace that archive, refresh its lockfile integrity with npm, and re-run `npm run install:dropins`. Confirm the lockfile actually contains the new archive integrity: npm can retain the old integrity when an archive is replaced under the same name. The package's source and archive must ship together. Once beta.9 is published, switch the dependency to exact `0.0.1-beta.9`, regenerate the lockfile, re-vendor, and remove the local archive.

The checkout awaits the nonce/device-data payment save before calling Order's public placeOrder API. Wallet authorization calls the same validation/submission path. The host hides PlaceOrder through its public `active` prop for wallets. Payment instances and event subscriptions are torn down when switching methods or after order/reset events. Slot rendering returns before SDK initialization completes, allowing hosted-field iframes to mount.

## Validation and release gates

`npm run lint` and `npm test` cover the frontend; the package has its own lint and ten payment regression tests. The frontend's schema adapter tests use the actual installed Order fragments and verify correct totals, preserved errors, and idempotent registration. A clean install and explicit vendoring are required in CI.

Browser validation against the hosted sandbox reached guest checkout with addresses, shipping, cart totals, all five Braintree methods, and real card hosted fields. Card nonce generation, 3DS, and payment persistence reached order submission. The hosted backend then returned **"Unable to place order: A server error stopped your order from being placed. Please try to place your order again"**. No successful order, invoice, or transaction has been verified for this upgrade. Resolve the hosted Commerce/App Builder failure and repeat successful/declined card orders, status/invoice checks, authenticated checkout, and wallet authorization/cancellation before release. Test doubles are not live transaction verification.

Apple Pay reports an eligible-device/browser warning in this browser. Wallet buttons/SDK initialization can be checked locally, but live authorization needs suitable HTTPS/domain registration, gateway configuration, buyer accounts and devices. The Braintree README contains the integration API and release checklist.
