import { createApi } from "@reduxjs/toolkit/query/react";
import { ApiError } from "./client";
import { authApi } from "./endpoints/auth";
import { categoriesApi } from "./endpoints/categories";
import { dashboardApi } from "./endpoints/dashboard";
import { notificationsApi } from "./endpoints/notifications";
import { requestsApi, type RequestFilters } from "./endpoints/requests";
import { usersApi } from "./endpoints/users";
import type { RequestStatus, Priority } from "./types";

const run = async <T>(operation: () => Promise<T>) => {
  try { return { data: await operation() }; }
  catch (error) { return { error: error instanceof ApiError ? error : new ApiError(0, "UNKNOWN", "Something went wrong", error) }; }
};

export const api = createApi({
  reducerPath: "api",
  baseQuery: async () => ({ error: new ApiError(0, "UNKNOWN", "Use an endpoint query") }),
  tagTypes: ["Request", "Summary", "Staff", "Category", "Notification"],
  endpoints: (build) => ({
    listRequests: build.query<Awaited<ReturnType<typeof requestsApi.list>>, RequestFilters>({ queryFn: (filters) => run(() => requestsApi.list(filters)), providesTags: ["Request"] }),
    getRequest: build.query<Awaited<ReturnType<typeof requestsApi.get>>, string>({ queryFn: (id) => run(() => requestsApi.get(id)), providesTags: (_r, _e, id) => [{ type: "Request", id }] }),
    createRequest: build.mutation<Awaited<ReturnType<typeof requestsApi.create>>, { body: {title:string; description:string; categoryId:string; priority:Priority}; key:string }>({ queryFn: ({body,key}) => run(() => requestsApi.create(body,key)), invalidatesTags: ["Request", "Summary"] }),
    changeRequestStatus: build.mutation<Awaited<ReturnType<typeof requestsApi.changeStatus>>, {id:string; body:{status:RequestStatus; note?:string; version:number}}>({ queryFn: ({id,body}) => run(() => requestsApi.changeStatus(id,body)), invalidatesTags: (_r,_e,{id}) => [{type:"Request",id},"Request","Summary"] }),
    changeRequestAssignee: build.mutation<Awaited<ReturnType<typeof requestsApi.changeAssignee>>, {id:string; body:{assigneeId:string|null;version:number}}>({ queryFn: ({id,body}) => run(() => requestsApi.changeAssignee(id,body)), invalidatesTags: (_r,_e,{id}) => [{type:"Request",id},"Request","Summary","Staff"] }),
    getSummary: build.query<Awaited<ReturnType<typeof dashboardApi.summary>>, void>({ queryFn: () => run(dashboardApi.summary), providesTags: ["Summary"] }),
    getStaff: build.query<Awaited<ReturnType<typeof usersApi.listStaff>>, void>({ queryFn: () => run(usersApi.listStaff), providesTags: ["Staff"] }),
    createAgent: build.mutation<Awaited<ReturnType<typeof usersApi.createAgent>>, {name:string;email:string;password:string}>({ queryFn: (body) => run(() => usersApi.createAgent(body)), invalidatesTags: ["Staff"] }),
    getCategories: build.query<Awaited<ReturnType<typeof categoriesApi.list>>, void>({ queryFn: () => run(categoriesApi.list), providesTags: ["Category"] }),
    getAllCategories: build.query<Awaited<ReturnType<typeof categoriesApi.listAll>>, void>({ queryFn: () => run(categoriesApi.listAll), providesTags: ["Category"] }),
    createCategory: build.mutation<Awaited<ReturnType<typeof categoriesApi.create>>, {name:string;description?:string}>({ queryFn: (body) => run(() => categoriesApi.create(body)), invalidatesTags: ["Category"] }),
    updateCategory: build.mutation<Awaited<ReturnType<typeof categoriesApi.update>>, {id:string;body:{name?:string;description?:string|null;isActive?:boolean}}>({ queryFn: ({id,body}) => run(() => categoriesApi.update(id,body)), invalidatesTags: ["Category"] }),
    getNotifications: build.query<Awaited<ReturnType<typeof notificationsApi.list>>, Parameters<typeof notificationsApi.list>[0]>({ queryFn: (params) => run(() => notificationsApi.list(params)), providesTags: ["Notification"] }),
    getUnreadCount: build.query<Awaited<ReturnType<typeof notificationsApi.unreadCount>>, void>({ queryFn: () => run(notificationsApi.unreadCount), providesTags: ["Notification"] }),
    markNotificationsRead: build.mutation<Awaited<ReturnType<typeof notificationsApi.markRead>>, {all:true}|{ids:string[]}>({ queryFn: (body) => run(() => notificationsApi.markRead(body)), invalidatesTags: ["Notification"] }),
    // Auth remains in the existing auth flow, which has multi-step navigation and session handling.
    checkSession: build.query<Awaited<ReturnType<typeof authApi.me>>, void>({ queryFn: () => run(authApi.me) }),
  }),
});

export const {
  useListRequestsQuery, useGetRequestQuery, useCreateRequestMutation,
  useChangeRequestStatusMutation, useChangeRequestAssigneeMutation, useGetSummaryQuery,
  useGetStaffQuery, useCreateAgentMutation, useGetCategoriesQuery, useGetAllCategoriesQuery,
  useCreateCategoryMutation, useUpdateCategoryMutation, useGetNotificationsQuery,
  useGetUnreadCountQuery, useMarkNotificationsReadMutation,
} = api;
