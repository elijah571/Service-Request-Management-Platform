import { createApi, fakeBaseQuery } from "@reduxjs/toolkit/query/react";
import { ApiError, serializeApiError, type ApiErrorPayload } from "./client";
import { authApi } from "./endpoints/auth";
import { categoriesApi } from "./endpoints/categories";
import { dashboardApi } from "./endpoints/dashboard";
import { notificationsApi } from "./endpoints/notifications";
import { requestsApi, type RequestFilters } from "./endpoints/requests";
import { usersApi } from "./endpoints/users";
import type { Priority, RequestStatus } from "./types";

async function run<T>(operation: () => Promise<T>) {
  try {
    return { data: await operation() };
  } catch (error) {
    const apiError =
      error instanceof ApiError
        ? error
        : new ApiError(0, "UNKNOWN", "Something went wrong", error);
    return {
      error: serializeApiError(apiError),
    };
  }
}

export const api = createApi({
  reducerPath: "api",
  baseQuery: fakeBaseQuery<ApiErrorPayload>(),
  tagTypes: [
    "Request",
    "Summary",
    "Staff",
    "Category",
    "Notification",
    "Session",
  ],
  endpoints: (build) => ({
    listRequests: build.query<
      Awaited<ReturnType<typeof requestsApi.list>>,
      RequestFilters
    >({
      queryFn: (filters) => run(() => requestsApi.list(filters)),
      providesTags: ["Request"],
    }),
    getRequest: build.query<
      Awaited<ReturnType<typeof requestsApi.get>>,
      string
    >({
      queryFn: (id) => run(() => requestsApi.get(id)),
      providesTags: (_result, _error, id) => [{ type: "Request", id }],
    }),
    createRequest: build.mutation<
      Awaited<ReturnType<typeof requestsApi.create>>,
      {
        body: {
          title: string;
          description: string;
          categoryId: string;
          priority: Priority;
        };
        key: string;
      }
    >({
      queryFn: ({ body, key }) => run(() => requestsApi.create(body, key)),
      invalidatesTags: ["Request", "Summary"],
    }),
    changeRequestStatus: build.mutation<
      Awaited<ReturnType<typeof requestsApi.changeStatus>>,
      {
        id: string;
        body: { status: RequestStatus; note?: string; version: number };
      }
    >({
      queryFn: ({ id, body }) => run(() => requestsApi.changeStatus(id, body)),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Request", id },
        "Request",
        "Summary",
      ],
    }),
    changeRequestAssignee: build.mutation<
      Awaited<ReturnType<typeof requestsApi.changeAssignee>>,
      { id: string; body: { assigneeId: string | null; version: number } }
    >({
      queryFn: ({ id, body }) => run(() => requestsApi.changeAssignee(id, body)),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Request", id },
        "Request",
        "Summary",
        "Staff",
      ],
    }),
    getSummary: build.query<
      Awaited<ReturnType<typeof dashboardApi.summary>>,
      void
    >({
      queryFn: () => run(dashboardApi.summary),
      providesTags: ["Summary"],
    }),
    getStaff: build.query<
      Awaited<ReturnType<typeof usersApi.listStaff>>,
      void
    >({
      queryFn: () => run(usersApi.listStaff),
      providesTags: ["Staff"],
    }),
    createAgent: build.mutation<
      Awaited<ReturnType<typeof usersApi.createAgent>>,
      Parameters<typeof usersApi.createAgent>[0]
    >({
      queryFn: (body) => run(() => usersApi.createAgent(body)),
      invalidatesTags: ["Staff"],
    }),
    getCategories: build.query<
      Awaited<ReturnType<typeof categoriesApi.list>>,
      void
    >({
      queryFn: () => run(categoriesApi.list),
      providesTags: ["Category"],
    }),
    getAllCategories: build.query<
      Awaited<ReturnType<typeof categoriesApi.listAll>>,
      void
    >({
      queryFn: () => run(categoriesApi.listAll),
      providesTags: ["Category"],
    }),
    createCategory: build.mutation<
      Awaited<ReturnType<typeof categoriesApi.create>>,
      Parameters<typeof categoriesApi.create>[0]
    >({
      queryFn: (body) => run(() => categoriesApi.create(body)),
      invalidatesTags: ["Category"],
    }),
    updateCategory: build.mutation<
      Awaited<ReturnType<typeof categoriesApi.update>>,
      { id: string; body: Parameters<typeof categoriesApi.update>[1] }
    >({
      queryFn: ({ id, body }) => run(() => categoriesApi.update(id, body)),
      invalidatesTags: ["Category"],
    }),
    getNotifications: build.query<
      Awaited<ReturnType<typeof notificationsApi.list>>,
      Parameters<typeof notificationsApi.list>[0]
    >({
      queryFn: (params) => run(() => notificationsApi.list(params)),
      providesTags: ["Notification"],
    }),
    getUnreadCount: build.query<
      Awaited<ReturnType<typeof notificationsApi.unreadCount>>,
      void
    >({
      queryFn: () => run(notificationsApi.unreadCount),
      providesTags: ["Notification"],
    }),
    markNotificationsRead: build.mutation<
      Awaited<ReturnType<typeof notificationsApi.markRead>>,
      Parameters<typeof notificationsApi.markRead>[0]
    >({
      queryFn: (body) => run(() => notificationsApi.markRead(body)),
      invalidatesTags: ["Notification"],
    }),
    checkSession: build.query<
      Awaited<ReturnType<typeof authApi.me>>,
      void
    >({
      queryFn: () => run(authApi.me),
      providesTags: ["Session"],
    }),
    register: build.mutation<
      Awaited<ReturnType<typeof authApi.register>>,
      Parameters<typeof authApi.register>[0]
    >({
      queryFn: (body) => run(() => authApi.register(body)),
    }),
    verifyEmail: build.mutation<
      Awaited<ReturnType<typeof authApi.verifyEmail>>,
      Parameters<typeof authApi.verifyEmail>[0]
    >({
      queryFn: (body) => run(() => authApi.verifyEmail(body)),
      invalidatesTags: ["Session"],
    }),
    resendVerificationEmail: build.mutation<
      Awaited<ReturnType<typeof authApi.resendEmail>>,
      Parameters<typeof authApi.resendEmail>[0]
    >({
      queryFn: (body) => run(() => authApi.resendEmail(body)),
    }),
    login: build.mutation<
      Awaited<ReturnType<typeof authApi.login>>,
      Parameters<typeof authApi.login>[0]
    >({
      queryFn: (body) => run(() => authApi.login(body)),
      invalidatesTags: ["Session"],
    }),
    logout: build.mutation<
      Awaited<ReturnType<typeof authApi.logout>>,
      void
    >({
      queryFn: () => run(authApi.logout),
      invalidatesTags: ["Session"],
    }),
    forgotPassword: build.mutation<
      Awaited<ReturnType<typeof authApi.forgotPassword>>,
      Parameters<typeof authApi.forgotPassword>[0]
    >({
      queryFn: (body) => run(() => authApi.forgotPassword(body)),
    }),
    verifyResetCode: build.mutation<
      Awaited<ReturnType<typeof authApi.verifyResetCode>>,
      Parameters<typeof authApi.verifyResetCode>[0]
    >({
      queryFn: (body) => run(() => authApi.verifyResetCode(body)),
    }),
    resetPassword: build.mutation<
      Awaited<ReturnType<typeof authApi.resetPassword>>,
      Parameters<typeof authApi.resetPassword>[0]
    >({
      queryFn: (body) => run(() => authApi.resetPassword(body)),
    }),
    changePassword: build.mutation<
      Awaited<ReturnType<typeof authApi.changePassword>>,
      Parameters<typeof authApi.changePassword>[0]
    >({
      queryFn: (body) => run(() => authApi.changePassword(body)),
      invalidatesTags: ["Session"],
    }),
    deleteAccount: build.mutation<
      Awaited<ReturnType<typeof authApi.deleteAccount>>,
      Parameters<typeof authApi.deleteAccount>[0]
    >({
      queryFn: (body) => run(() => authApi.deleteAccount(body)),
      invalidatesTags: ["Session"],
    }),
  }),
});

export const {
  useListRequestsQuery,
  useGetRequestQuery,
  useCreateRequestMutation,
  useChangeRequestStatusMutation,
  useChangeRequestAssigneeMutation,
  useGetSummaryQuery,
  useGetStaffQuery,
  useCreateAgentMutation,
  useGetCategoriesQuery,
  useGetAllCategoriesQuery,
  useCreateCategoryMutation,
  useUpdateCategoryMutation,
  useGetNotificationsQuery,
  useGetUnreadCountQuery,
  useMarkNotificationsReadMutation,
  useRegisterMutation,
  useVerifyEmailMutation,
  useResendVerificationEmailMutation,
  useLoginMutation,
  useLogoutMutation,
  useForgotPasswordMutation,
  useVerifyResetCodeMutation,
  useResetPasswordMutation,
  useChangePasswordMutation,
  useDeleteAccountMutation,
  useLazyCheckSessionQuery,
} = api;
