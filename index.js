import axios from "axios";
import dotenv from "dotenv";

dotenv.config();

const SHOPIFY_API_URL = `https://${process.env.SHOPIFY_STORE_NAME}.myshopify.com/admin/api/2025-07/graphql.json`;
const SHOPIFY_ACCESS_TOKEN = process.env.SHOPIFY_ADMIN_ACCESS_TOKEN;

const fetchProductsBySkus = async (skus) => {
  const queryString = skus.map(sku => `sku:${sku}`).join(" OR ");
  // const queryString = skus.map(sku => `sku:"${sku}"`).join(" OR ");
  // console.log(queryString, '090909');

  try {
    const response = await axios.post(
      SHOPIFY_API_URL,
      {
        query: `
          query ProductsBySkus($query: String!) {
            products(first: 100, query: $query) {
              edges {
                node {
                  id
                  handle
                  variants(first: 1) {
                    edges {
                      node {
                        sku
                      }
                    }
                  }
                }
              }
            }
          }
        `,
        variables: { query: queryString }
      },
      {
        headers: {
          "Content-Type": "application/json",
          "X-Shopify-Access-Token": SHOPIFY_ACCESS_TOKEN
        }
      }
    );

    const edges = response.data.data?.products?.edges || [];
    const results = {};

    edges.forEach(edge => {
      const productId = edge.node.id;
      const handle = edge.node.handle;
      const sku = edge.node.variants.edges[0]?.node.sku;
      if (sku) results[sku] = { productId, handle };
    });

    return results;
  } catch (err) {
    console.error("Error fetching products by SKUs:", err.message);
    return {};
  }
};

const updateProductMetafields = async (productId, data) => {
  const metafields = Object.entries(data).map(([key, value]) => ({
    ownerId: productId,
    namespace: "custom",
    key,
    type: "single_line_text_field",
    value
  }));

  try {
    const response = await axios.post(
      SHOPIFY_API_URL,
      {
        query: `
          mutation metafieldsSet($metafields: [MetafieldsSetInput!]!) {
            metafieldsSet(metafields: $metafields) {
              metafields {
                key
                namespace
                value
                createdAt
                updatedAt
              }
              userErrors {
                field
                message
                code
              }
            }
          }
        `,
        variables: { metafields }
      },
      {
        headers: {
          "Content-Type": "application/json",
          "X-Shopify-Access-Token": SHOPIFY_ACCESS_TOKEN
        }
      }
    );

    const { metafieldsSet } = response.data.data || {};
    if (metafieldsSet?.userErrors?.length) {
      console.error(`Update failed for product ${productId}:, ${JSON.stringify(metafieldsSet.userErrors)}`);
      return false;
    }

    console.log(`Updated product ${productId}:, metafieldsSet.metafields`);
    return true;
  } catch (err) {
    console.error(`Error updating metafields for product ${productId}:`, err.message);
    return false;
  }
};

const run = async (productsData) => {
  const skus = [...new Set(productsData.map(p => p.sku))];
  const productMap = await fetchProductsBySkus(skus);

  let successCount = 0;
  let failCount = 0;
  const handles = [];

  for (const item of productsData) {
    const { sku, ...fields } = item;
    const productEntry = productMap[sku];

    if (!productEntry) {
      console.warn(`${sku}`);
      failCount++;
      continue;
    }

    const { productId, handle } = productEntry;
    handles.push(handle);

    const success = await updateProductMetafields(productId, fields);
    if (success) successCount++;
    else failCount++;
  }

  console.log(`\nUpdate Summary: ${successCount} success, ${failCount} failed`);
  console.log(`Handles: ${handles.join(",")}`);
};

const screws = [
{ sku: "MS51967-3", diameter: "1/4", thread: "20" },
{ sku: "MS51967-6", diameter: "5/16", thread: "18" },
{ sku: "MS51967-9", diameter: "3/8", thread: "16" },
{ sku: "MS51967-12", diameter: "7/16", thread: "14" },
{ sku: "MS51967-15", diameter: "1/2", thread: "13" },
{ sku: "MS51967-18", diameter: "9/16", thread: "12" },
{ sku: "MS51967-21", diameter: "5/8", thread: "11" },
{ sku: "MS51967-24", diameter: "3/4", thread: "10" },
];





















run(screws).catch(console.error);
