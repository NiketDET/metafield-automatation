import axios from "axios";
import dotenv from "dotenv";

dotenv.config();

const SHOPIFY_API_URL = `https://${process.env.SHOPIFY_STORE_NAME}.myshopify.com/admin/api/2025-07/graphql.json`;
const SHOPIFY_ACCESS_TOKEN = process.env.SHOPIFY_ADMIN_ACCESS_TOKEN;

const fetchProductsByHandles = async (handlesArray) => {
  console.log(`\nConnecting to: ${SHOPIFY_API_URL}`);
  
  const queryString = handlesArray.map(handle => `handle:${handle}`).join(" OR ");
  const maxRetries = 3;
  let attempt = 0;

  while (attempt < maxRetries) {
    try {
      const response = await axios.post(
        SHOPIFY_API_URL,
        {
          query: `
            query ProductsByHandles($query: String!) {
              products(first: 100, query: $query) {
                edges {
                  node {
                    id
                    handle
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
          },
          timeout: 10000 // 10 second timeout
        }
      );

      const edges = response.data.data?.products?.edges || [];
      const results = {};

      edges.forEach(edge => {
        const productId = edge.node.id;
        const handle = edge.node.handle;
        if (handle) results[handle] = { productId };
      });

      return results;
    } catch (err) {
      attempt++;
      console.error(`Attempt ${attempt} failed: ${err.message}`);
      
      if (attempt >= maxRetries) {
        console.error("All attempts to fetch products failed.");
        return {};
      }
      
      // Wait before retrying (1s, 2s, 3s...)
      console.log(`Retrying in ${attempt}s...`);
      await new Promise(resolve => setTimeout(resolve, attempt * 1000));
    }
  }
};

const updateProductMetafields = async (productId, data) => {
  const metafields = Object.entries(data).map(([key, value]) => {
    let type = "single_line_text_field";
    let formattedValue = value;
    
    // 1. Auto-detect Array (List of Metaobjects or text)
    if (Array.isArray(value)) {
      if (value.length > 0 && typeof value[0] === "string" && value[0].startsWith("gid://shopify/Metaobject/")) {
        type = "list.metaobject_reference";
      } else {
        type = "list.single_line_text_field";
      }
      // Shopify requires arrays to be JSON stringified
      formattedValue = JSON.stringify(value);
    } 
    // 2. Auto-detect single Metaobject reference
    else if (typeof value === "string" && value.startsWith("gid://shopify/Metaobject/")) {
      type = "metaobject_reference";
    }

    return {
      ownerId: productId,
      namespace: "custom",
      key,
      type,
      value: formattedValue
    };
  });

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
      console.error(`Update failed for product ${productId}: ${JSON.stringify(metafieldsSet.userErrors)}`);
      return false;
    }

    console.log(`Updated product ${productId}`);
    return true;
  } catch (err) {
    console.error(`Error updating metafields for product ${productId}:`, err.message);
    return false;
  }
};

const run = async (productsData) => {
  const handlesList = [...new Set(productsData.map(p => p.handle))];
  const productMap = await fetchProductsByHandles(handlesList);

  let successCount = 0;
  let failCount = 0;
  const processedHandles = [];

  for (const item of productsData) {
    const { handle, ...fields } = item;
    const productEntry = productMap[handle];

    if (!productEntry) {
      console.warn(`Could not find product for handle: ${handle}`);
      failCount++;
      continue;
    }

    const { productId } = productEntry;
    processedHandles.push(handle);

    const success = await updateProductMetafields(productId, fields);
    if (success) successCount++;
    else failCount++;
  }

  console.log(`\nUpdate Summary: ${successCount} success, ${failCount} failed`);
  console.log(`Successfully updated handles: ${processedHandles.join(", ")}`);
};

// Replace SKUs with Product Handles here:
// At the bottom of index.js
// const screws = [
//   { 
//     handle: "teddy-soft-toy", 
//     product_category: "Toy",
    
//     // 1. Single Metaobject example:
//     main_tab: "gid://shopify/Metaobject/177729470595",
    
//     // 2. LIST of Metaobjects example (notice the square brackets):
//     related_tabs: [
//       "gid://shopify/Metaobject/177729470595",
//       "gid://shopify/Metaobject/987654321000",
//       "gid://shopify/Metaobject/112233445566"
//     ]
//   }
// ];

// At the bottom of index.js
const screws = [
  { 
    handle: "fress-grass-iced-copy", 
    product_tabs: [
       "gid://shopify/Metaobject/177729405059",
       "gid://shopify/Metaobject/177729437827",
       "gid://shopify/Metaobject/177729470595"
    ]
  },
    { 
    handle: "fress-grass-iced", 
    product_tabs: [
      "gid://shopify/Metaobject/177729470595",
      "gid://shopify/Metaobject/177729405059",
      "gid://shopify/Metaobject/177729437827"
    ]
  },
    { 
    handle: "wave-trail-bundle", 
    product_tabs: [
      "gid://shopify/Metaobject/177729437827",
      "gid://shopify/Metaobject/177729470595",
      "gid://shopify/Metaobject/177729405059"
    ]
  },
    { 
    handle: "red-iced-tea", 
    product_tabs: [
      "gid://shopify/Metaobject/177729437827",
      "gid://shopify/Metaobject/177729470595",
      "gid://shopify/Metaobject/177729405059"
    ]
  },
  { 
    handle: "iced-tea", 
    product_tabs: [
      "gid://shopify/Metaobject/177729437827",
      "gid://shopify/Metaobject/177729470595",
      "gid://shopify/Metaobject/177729405059"
    ]
  }
];





















run(screws).catch(console.error);
