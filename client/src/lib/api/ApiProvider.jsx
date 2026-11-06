import { createContext, useContext } from 'react';

const ApiContext = createContext(null);

/**
 * Puts the API client in context. The app passes the real client; tests pass a double:
 * `<ApiProvider client={{ getProfile: async () => ({...}) }}>`.
 * @param {{ client: import('./client.js').ApiClient, children: import('react').ReactNode }} props
 */
export function ApiProvider({ client, children }) {
  return <ApiContext.Provider value={client}>{children}</ApiContext.Provider>;
}

/** The API client from context. Throws if used outside `ApiProvider`. */
export function useApi() {
  const client = useContext(ApiContext);
  if (!client) throw new Error('useApi() must be used inside <ApiProvider>');
  return client;
}
