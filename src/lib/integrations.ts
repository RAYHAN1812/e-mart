import "server-only";

/**
 * Which outside services have credentials on this server. Used to show staff what is ready;
 * the values themselves never leave the server.
 */
const has = (...keys: string[]) => keys.every((k) => !!process.env[k]?.trim());

export function integrationStatus() {
  return {
    payments: {
      cod: true,
      sslcommerz: has("SSLCOMMERZ_STORE_ID", "SSLCOMMERZ_STORE_PASSWORD"),
      bkash: has("BKASH_APP_KEY", "BKASH_APP_SECRET", "BKASH_USERNAME", "BKASH_PASSWORD"),
      nagad: has("NAGAD_MERCHANT_ID", "NAGAD_MERCHANT_PRIVATE_KEY", "NAGAD_PG_PUBLIC_KEY"),
      // Rocket has no public merchant API. It will use send-money with a transaction ID that staff
      // confirm; it stays off until that flow is built.
      rocket: false,
    },
    couriers: {
      steadfast: has("STEADFAST_API_KEY", "STEADFAST_SECRET_KEY"),
      pathao: has("PATHAO_CLIENT_ID", "PATHAO_CLIENT_SECRET", "PATHAO_USERNAME", "PATHAO_PASSWORD", "PATHAO_STORE_ID"),
      redx: has("REDX_API_TOKEN"),
    },
  };
}
