'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { Plus, Activity, Trash2, Clock, CheckCircle2, XCircle, Search, Filter } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Dialog, Transition } from '@headlessui/react';
import { Fragment } from 'react';
import { AreaChart, Area, ResponsiveContainer, YAxis } from 'recharts';
import AddSiteModal from '@/components/AddSiteModal';

interface LatencyData {
  timestamp: string;
  latency: number;
}

interface Site {
  id: number;
  name: string;
  url: string;
  status: boolean;
  response_time: number | null;
  last_checked: string;
  uptime_percentage: number;
  history_30d: boolean[];
  latency_history: LatencyData[];
}

interface Analytics {
  uptime_percentage: number;
  peak_latency: number;
  average_latency: number;
  downtime_events: { timestamp: string }[];
  latency_history: LatencyData[];
}

const API_URL = 'http://127.0.0.1:8000';
const fetcher = (url: string) => fetch(url).then((res) => res.json());

export default function Dashboard() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [selectedSite, setSelectedSite] = useState<Site | null>(null);

  const { data: sites = [], isLoading, mutate } = useSWR<Site[]>(`${API_URL}/sites`, fetcher, {
    refreshInterval: 10000,
  });

  const { data: analytics, isLoading: analyticsLoading } = useSWR<Analytics>(
    selectedSite ? `${API_URL}/sites/${selectedSite.id}/analytics` : null,
    fetcher
  );

  const handleAddSite = async (name: string, url: string) => {
    try {
      const res = await fetch(`${API_URL}/sites`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, url }),
      });
      if (res.ok) {
        mutate();
      }
    } catch (error) {
      console.error('Failed to add site:', error);
    }
  };

  const handleDeleteSite = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    try {
      const res = await fetch(`${API_URL}/sites/${id}`, { method: 'DELETE' });
      if (res.ok) {
        mutate();
      }
    } catch (error) {
      console.error('Failed to delete site:', error);
    }
  };

  const filteredSites = sites.filter((site) => {
    const matchesSearch = site.name.toLowerCase().includes(searchQuery.toLowerCase()) || site.url.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'All' ? true : statusFilter === 'Online' ? site.status : !site.status;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-200 selection:bg-emerald-500/30 font-sans">
      <header className="border-b border-white/10 bg-slate-950/50 backdrop-blur-xl sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="text-emerald-500" size={24} />
            <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-emerald-400 to-cyan-400 bg-clip-text text-transparent">SitePulse</h1>
            <span className="text-[10px] font-semibold tracking-wider uppercase bg-slate-800 text-slate-400 px-2 py-0.5 rounded-full ml-2 border border-slate-700 shadow-inner">CloudSentinel</span>
          </div>
          <button 
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-2 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white px-5 py-2 rounded-lg font-medium transition-all shadow-[0_0_15px_rgba(16,185,129,0.3)] hover:shadow-[0_0_25px_rgba(16,185,129,0.5)] border border-emerald-400/20"
          >
            <Plus size={18} />
            <span className="hidden sm:inline tracking-wide">Add Site</span>
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-10">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-10">
          <div>
            <h2 className="text-3xl font-extrabold text-white tracking-tight mb-1">Monitored Services</h2>
            <p className="text-slate-400 font-medium">Real-time status, latency metrics, and 30-day uptime history.</p>
          </div>
          
          <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input 
                type="text" 
                placeholder="Search..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full sm:w-64 bg-slate-900/50 backdrop-blur-sm border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all shadow-inner"
              />
            </div>
            <div className="relative">
              <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <select 
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full sm:w-40 bg-slate-900/50 backdrop-blur-sm border border-white/10 rounded-xl pl-10 pr-8 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all appearance-none cursor-pointer shadow-inner"
              >
                <option value="All">All Status</option>
                <option value="Online">Online</option>
                <option value="Offline">Offline</option>
              </select>
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-32">
            <div className="relative w-16 h-16">
              <div className="absolute inset-0 rounded-full border-t-2 border-emerald-500 animate-spin"></div>
              <div className="absolute inset-2 rounded-full border-r-2 border-cyan-500 animate-spin" style={{ animationDirection: 'reverse', animationDuration: '1.5s' }}></div>
            </div>
          </div>
        ) : filteredSites.length === 0 ? (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
            className="text-center py-24 bg-slate-900/40 backdrop-blur-md border border-white/10 rounded-2xl shadow-[0_8px_30px_rgba(0,0,0,0.12)]"
          >
            <div className="bg-slate-800/50 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6 border border-white/5">
              <Activity className="h-10 w-10 text-emerald-500/80" />
            </div>
            <h3 className="text-xl font-bold text-white mb-2">No sites found</h3>
            <p className="text-slate-400 mb-6 max-w-md mx-auto">Get started by adding a website to monitor its real-time availability and latency performance.</p>
            <button 
              onClick={() => setIsModalOpen(true)}
              className="text-emerald-400 hover:text-emerald-300 font-semibold tracking-wide transition-colors"
            >
              Add your first site &rarr;
            </button>
          </motion.div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <AnimatePresence>
              {filteredSites.map((site, idx) => (
                <motion.div
                  key={site.id}
                  layout
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.4, delay: idx * 0.05, ease: [0.23, 1, 0.32, 1] }}
                  onClick={() => setSelectedSite(site)}
                  className="bg-slate-900/40 backdrop-blur-md border border-white/10 rounded-2xl p-6 hover:border-emerald-500/30 transition-all cursor-pointer group relative overflow-hidden flex flex-col h-full shadow-[0_8px_30px_rgb(0,0,0,0.12)] hover:shadow-[0_8px_30px_rgba(16,185,129,0.1)]"
                >
                  <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                  
                  <div className="flex justify-between items-start mb-5">
                    <div className="overflow-hidden flex-1 pr-4">
                      <h3 className="font-bold text-lg text-white truncate tracking-tight" title={site.name}>{site.name}</h3>
                      <a href={site.url} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()} className="text-sm text-slate-400 hover:text-emerald-400 transition-colors truncate block mt-0.5" title={site.url}>
                        {site.url}
                      </a>
                    </div>
                    <button 
                      onClick={(e) => handleDeleteSite(e, site.id)}
                      className="text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 p-2 rounded-lg transition-all opacity-0 group-hover:opacity-100 flex-shrink-0"
                      title="Remove site"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                  
                  {/* Trend Chart */}
                  <div className="h-16 mb-4 w-full -mx-2 px-2">
                    {site.latency_history && site.latency_history.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={site.latency_history}>
                          <defs>
                            <linearGradient id={`colorLatency-${site.id}`} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor={site.status ? (site.response_time && site.response_time > 500 ? '#fbbf24' : '#10b981') : '#f43f5e'} stopOpacity={0.3}/>
                              <stop offset="95%" stopColor={site.status ? (site.response_time && site.response_time > 500 ? '#fbbf24' : '#10b981') : '#f43f5e'} stopOpacity={0}/>
                            </linearGradient>
                          </defs>
                          <Area 
                            type="monotone" 
                            dataKey="latency" 
                            stroke={site.status ? (site.response_time && site.response_time > 500 ? '#fbbf24' : '#10b981') : '#f43f5e'} 
                            strokeWidth={2}
                            fillOpacity={1} 
                            fill={`url(#colorLatency-${site.id})`} 
                            isAnimationActive={false}
                          />
                          <YAxis domain={['auto', 'auto']} hide />
                        </AreaChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-slate-600 font-medium">No trend data</div>
                    )}
                  </div>

                  <div className="mt-auto">
                    <div className="flex gap-[2px] items-end h-8 bg-slate-950/60 p-1 rounded-lg border border-white/5 mb-5">
                      {site.history_30d.map((up, i) => (
                        <div
                          key={i}
                          className={`flex-1 rounded-[1px] transition-colors cursor-help ${up ? 'bg-emerald-500/80 hover:bg-emerald-400' : 'bg-rose-500/80 hover:bg-rose-400'}`}
                          style={{ height: up ? '100%' : '35%' }}
                          title={up ? `Day ${i + 1}: Online` : `Day ${i + 1}: Offline`}
                        />
                      ))}
                    </div>

                    <div className="flex items-center gap-4 pt-4 border-t border-white/10">
                      <div className="flex items-center gap-2 flex-1">
                        {site.status ? (
                          <div className="flex items-center gap-2.5 text-emerald-400 bg-emerald-500/10 px-3 py-1.5 rounded-full text-xs font-bold tracking-wide border border-emerald-500/20 shadow-[0_0_10px_rgba(16,185,129,0.1)]">
                            <span className="relative flex h-2.5 w-2.5">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                            </span>
                            LIVE
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 text-rose-400 bg-rose-500/10 px-3 py-1.5 rounded-full text-xs font-bold tracking-wide border border-rose-500/20 shadow-[0_0_10px_rgba(244,63,94,0.1)]">
                            <XCircle size={14} className="text-rose-500" />
                            DOWN
                          </div>
                        )}
                      </div>
                      
                      <div className="text-right flex-shrink-0">
                        <div className={`text-base font-mono font-bold tracking-tight ${site.response_time && site.response_time > 500 ? 'text-amber-400' : 'text-slate-200'}`}>
                          {site.response_time !== null ? `${Math.round(site.response_time)} ms` : '--'}
                        </div>
                        <div className="text-[10px] text-slate-500 flex items-center justify-end gap-1 mt-0.5 uppercase tracking-wider font-semibold">
                          <Clock size={10} />
                          {new Date(site.last_checked).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </main>

      <AddSiteModal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)} 
        onAdd={handleAddSite} 
      />

      {/* Detailed Analytics Modal */}
      <Transition appear show={!!selectedSite} as={Fragment}>
        <Dialog as="div" className="relative z-50" onClose={() => setSelectedSite(null)}>
          <Transition.Child
            as={Fragment}
            enter="ease-out duration-300"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-200"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm" />
          </Transition.Child>

          <div className="fixed inset-0 overflow-y-auto">
            <div className="flex min-h-full items-center justify-center p-4 text-center">
              <Transition.Child
                as={Fragment}
                enter="ease-out duration-300"
                enterFrom="opacity-0 scale-95"
                enterTo="opacity-100 scale-100"
                leave="ease-in duration-200"
                leaveFrom="opacity-100 scale-100"
                leaveTo="opacity-0 scale-95"
              >
                <Dialog.Panel className="w-full max-w-2xl transform overflow-hidden rounded-2xl bg-slate-900 border border-white/10 p-6 text-left align-middle shadow-[0_0_40px_rgba(0,0,0,0.5)] transition-all">
                  <Dialog.Title as="h3" className="text-2xl font-bold text-white mb-2 tracking-tight">
                    {selectedSite?.name} Analytics
                  </Dialog.Title>
                  <p className="text-sm text-slate-400 mb-6">{selectedSite?.url}</p>

                  {analyticsLoading || !analytics ? (
                    <div className="flex justify-center py-20">
                      <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-emerald-500"></div>
                    </div>
                  ) : (
                    <div className="space-y-6">
                      <div className="grid grid-cols-3 gap-4">
                        <div className="bg-slate-950/50 rounded-xl p-4 border border-white/5">
                          <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider mb-1">Uptime (30d)</p>
                          <p className="text-2xl font-bold text-emerald-400">{analytics.uptime_percentage}%</p>
                        </div>
                        <div className="bg-slate-950/50 rounded-xl p-4 border border-white/5">
                          <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider mb-1">Avg Latency</p>
                          <p className="text-2xl font-bold text-cyan-400">{analytics.average_latency} <span className="text-sm text-slate-500">ms</span></p>
                        </div>
                        <div className="bg-slate-950/50 rounded-xl p-4 border border-white/5">
                          <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider mb-1">Peak Latency</p>
                          <p className={`text-2xl font-bold ${analytics.peak_latency > 500 ? 'text-amber-400' : 'text-slate-200'}`}>
                            {analytics.peak_latency} <span className="text-sm text-slate-500">ms</span>
                          </p>
                        </div>
                      </div>

                      <div className="bg-slate-950/50 rounded-xl p-5 border border-white/5">
                        <h4 className="text-sm font-semibold text-white mb-4 uppercase tracking-wider">Recent Downtime Events</h4>
                        {analytics.downtime_events.length > 0 ? (
                          <div className="overflow-hidden rounded-lg border border-white/5 bg-slate-900">
                            <table className="min-w-full divide-y divide-white/5">
                              <thead className="bg-slate-800/50">
                                <tr>
                                  <th scope="col" className="px-4 py-3 text-left text-xs font-semibold text-slate-400 uppercase tracking-wider">Event</th>
                                  <th scope="col" className="px-4 py-3 text-right text-xs font-semibold text-slate-400 uppercase tracking-wider">Timestamp</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-white/5 bg-transparent">
                                {analytics.downtime_events.map((event, idx) => (
                                  <tr key={idx}>
                                    <td className="px-4 py-3 whitespace-nowrap">
                                      <div className="flex items-center gap-2 text-sm text-rose-400">
                                        <XCircle size={14} /> Service Offline
                                      </div>
                                    </td>
                                    <td className="px-4 py-3 whitespace-nowrap text-right text-sm text-slate-400 font-mono">
                                      {new Date(event.timestamp).toLocaleString()}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <div className="text-center py-6 border border-dashed border-white/10 rounded-lg bg-slate-900/30">
                            <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500/50 mb-2" />
                            <p className="text-slate-400 text-sm">No recent downtime events found.</p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="mt-8 text-right">
                    <button
                      type="button"
                      className="inline-flex justify-center rounded-lg border border-white/10 bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 transition-colors"
                      onClick={() => setSelectedSite(null)}
                    >
                      Close
                    </button>
                  </div>
                </Dialog.Panel>
              </Transition.Child>
            </div>
          </div>
        </Dialog>
      </Transition>
    </div>
  );
}
