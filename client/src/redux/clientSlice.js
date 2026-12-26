import { apiSlice } from "./apiSlice";

export const clientSlice = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    registerClient: builder.mutation({
      query: (data) => ({
        url: "/api/client/register",
        method: "POST",
        body: data,
      }),
      invalidatesTags: ["Client", "Location"],
    }),
    allClients: builder.query({
      query: (params = {}) => {
        const { limit, page, auditor } = params;
        const queryString = limit && page ? `?limit=${limit}&page=${page}` : "";

        return {
          url: `/api/client${queryString}`,
        };
      },
      providesTags: ["Client"],
    }),
    deleteClient: builder.mutation({
      query: (id) => ({
        url: `/api/client/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Client", "Location"],
    }),
    getSingleClient: builder.query({
      query: (id) => ({
        url: `/api/client/${id}`,
      }),
      providesTags: ["Client"],
    }),
    updateClient: builder.mutation({
      query: ({ id, data }) => ({
        url: `/api/client/update/${id}`,
        method: "PUT",
        body: data,
      }),
      invalidatesTags: ["Client", "Location"],
    }),
  }),
});

export const {
  useRegisterClientMutation,
  useAllClientsQuery,
  useGetSingleClientQuery,
  useDeleteClientMutation,
  useUpdateClientMutation,
} = clientSlice;
