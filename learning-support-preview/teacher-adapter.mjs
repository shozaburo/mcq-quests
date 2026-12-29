import {adaptPublicCatalog} from './catalog-adapter.mjs?v=20261230-current-catalog-v1';
// The provider must be a server-authenticated ACL check, never a client role flag.
// This interface is a proposal; instructor endpoint is not connected.
export async function loadInstructorIndex(provider,{signal}={}) {
  if(typeof provider!=='function') return {status:'unconnected',catalog:null};
  const response=await provider({signal});
  if(signal?.aborted) throw new DOMException('Aborted','AbortError');
  if(response?.status!=='authorized') return {status:'denied',catalog:null};
  const expiry=Date.parse(response.expiresAt);
  if(!Number.isFinite(expiry)||expiry<=Date.now()) return {status:'expired',catalog:null};
  // Initial release deliberately accepts ONLY the public catalog shape.
  // Restricted teacher fields require a separately reviewed server contract.
  return {status:'authorized',expiresAt:expiry,catalog:adaptPublicCatalog(response.catalog)};
}
