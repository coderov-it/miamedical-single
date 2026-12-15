# Storefront design system

## Product detail page

The product page uses the storefront tokens and the lighter theme type weights.
At `wide` it places the gallery and product information in the left column and
the order, delivery and help cards in the right column. Below `wide`, the order
column follows the gallery before the remaining product information. The mobile
price bar remains above the persistent navigation.

The specifications stay visible before the information tabs, as section "03
Scheda tecnica": a grid of white tiles on the tinted page, one per spec, icon or
initial beside a small label and the value. Rental packages are radio cards in a
container-query grid (four packages sit 2×2 or 4 across, the rest 2 or 3 across).
Past six packages the first five show and a "+ altre N durate" card opens the
rest; a checked hidden package opens them by itself. The selected package and
start date drive the estimate and return date. Both order actions use the same
validated GET form and field names. Unavailable products retain the order-card
identity and a phone action.

The breadcrumb category links to the filtered catalogue. Similar products share
the product's category and pricing mode and render after the main page, with a
bounded wait so an unavailable catalogue does not hold the product content.
