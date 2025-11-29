import axios from './axiosInstance';
import {
  AdminOverviewStats,
  RevenueSeriesResponse,
  TopEventStats,
} from '../types';

export async function fetchAdminOverviewStats(params?: { days?: number }) {
  const { data } = await axios.get<AdminOverviewStats>('/stats/overview', {
    params,
  });
  return data;
}

export async function fetchRevenueSeries(params?: { from?: string; to?: string }) {
  const { data } = await axios.get<RevenueSeriesResponse>('/stats/revenue-series', {
    params,
  });
  return data;
}

export async function fetchTopEvents(params?: { limit?: number; days?: number }) {
  const { data } = await axios.get<TopEventStats[]>('/stats/top-events', {
    params,
  });
  return data;
}

