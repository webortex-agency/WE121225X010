import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { setCredentials, logout } from './authSlice';
import { API_BASE } from '../utils/api';

const baseQuery = fetchBaseQuery({
  baseUrl: API_BASE,
  prepareHeaders: (headers, { getState }) => {
    const token = getState().auth.userInfo?.token;
    if (token) {
      headers.set('authorization', `Bearer ${token}`);
    }
    return headers;
  },
});

const baseQueryWithReauth = async (args, api, extraOptions) => {
  let result = await baseQuery(args, api, extraOptions);

  const url = typeof args === 'string' ? args : args?.url || '';
  const isAuthRequest = String(url).startsWith('/auth/');
  const refreshToken = api.getState().auth.userInfo?.refresh_token;

  if (result.error && result.error.status === 401 && !isAuthRequest && refreshToken) {
    const refreshResult = await baseQuery(
      {
        url: '/auth/refresh',
        method: 'POST',
        body: { refresh_token: refreshToken },
      },
      api,
      extraOptions
    );

    if (refreshResult.data?.token) {
      api.dispatch(setCredentials(refreshResult.data));
      result = await baseQuery(args, api, extraOptions);
    } else {
      api.dispatch(logout());
    }
  }

  return result;
};

export const apiSlice = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithReauth,
  tagTypes: ['Movie', 'Exhibitor', 'User', 'Collection', 'Assignment'],
  endpoints: (builder) => ({
    // Movies
    getMovies: builder.query({
      query: () => '/movies',
      providesTags: ['Movie'],
    }),
    getMovieById: builder.query({
      query: (id) => `/movies/${id}`,
      providesTags: ['Movie'],
    }),
    createMovie: builder.mutation({
      query: (data) => ({
        url: '/movies',
        method: 'POST',
        body: data,
      }),
      invalidatesTags: ['Movie'],
    }),
    updateMovie: builder.mutation({
      query: ({ id, ...data }) => ({
        url: `/movies/${id}`,
        method: 'PUT',
        body: data,
      }),
      invalidatesTags: ['Movie'],
    }),
    deleteMovie: builder.mutation({
      query: (id) => ({
        url: `/movies/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Movie'],
    }),
    // Exhibitors
    getExhibitors: builder.query({
      query: () => '/exhibitors',
      providesTags: ['Exhibitor'],
    }),
    createExhibitor: builder.mutation({
      query: (data) => ({
        url: '/exhibitors',
        method: 'POST',
        body: data,
      }),
      invalidatesTags: ['Exhibitor'],
    }),
    updateExhibitor: builder.mutation({
      query: ({ id, ...data }) => ({
        url: `/exhibitors/${id}`,
        method: 'PUT',
        body: data,
      }),
      invalidatesTags: ['Exhibitor'],
    }),
    deleteExhibitor: builder.mutation({
      query: (id) => ({
        url: `/exhibitors/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Exhibitor'],
    }),
    // Assignments
    createAssignments: builder.mutation({
      query: (data) => ({
        url: '/assignments',
        method: 'POST',
        body: data,
      }),
      invalidatesTags: ['Assignment'],
    }),
    getAssignmentsByMovie: builder.query({
      query: (movie_id) => `/assignments/${movie_id}`,
      providesTags: ['Assignment'],
    }),
  }),
});

// Export hooks
export const {
  useGetMoviesQuery,
  useGetMovieByIdQuery,
  useCreateMovieMutation,
  useUpdateMovieMutation,
  useDeleteMovieMutation,
  useGetExhibitorsQuery,
  useCreateExhibitorMutation,
  useUpdateExhibitorMutation,
  useDeleteExhibitorMutation,
  useCreateAssignmentsMutation,
  useGetAssignmentsByMovieQuery,
} = apiSlice;
