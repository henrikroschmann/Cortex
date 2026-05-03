/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Search, 
  Box
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type { Node, Edge, GraphData, Summary } from './types.ts';

const COLORS = {
  file: '#3b82f6',
  symbol: '#0f766e',
  event: '#a855f7',
  data: '#d97706',
  other: '#64748b'
};

export default function App() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [graph, setGraph] = useState<GraphData | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({
    type: '',
    role: '',
    edge: ''
  });
  const [traceResult, setTraceResult] = useState<string | null>(null);
  const [tracing, setTracing] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const positionsRef = useRef<Map<string, { x: number; y: number }>>(new Map());

  const fetchData = async (path: string) => {
    try {
      const res = await fetch(path);
      if (!res.ok) throw new Error('API request failed');
      return await res.json();
    } catch (err) {
      console.error(err);
      return null;
    }
  };

  const loadInitialData = async () => {
    setLoading(true);
    const summaryData = await fetchData('/api/summary');
    setSummary(summaryData);
    await loadGraph();
    setLoading(false);
  };

  const loadGraph = async () => {
    const params = new URLSearchParams({
      limit: '500',
      ...(search && { q: search }),
      ...(filters.type && { type: filters.type }),
      ...(filters.role && { role: filters.role }),
      ...(filters.edge && { edgeType: filters.edge })
    });
    const graphData = await fetchData(`/api/graph?${params.toString()}`);
    setGraph(graphData);
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  useEffect(() => {
    const timeout = setTimeout(loadGraph, 300);
    return () => clearTimeout(timeout);
  }, [search, filters]);

  useEffect(() => {
    if (!graph || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.parentElement?.getBoundingClientRect() || { width: 800, height: 600 };
      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      ctx.scale(dpr, dpr);
    };

    resize();

    const nodes = graph.nodes;
    const edges = graph.edges;
    const width = canvas.width / (window.devicePixelRatio || 1);
    const height = canvas.height / (window.devicePixelRatio || 1);
    const radius = Math.min(width, height) * 0.38;
    const centerX = width / 2;
    const centerY = height / 2;

    const newPositions = new Map();
    nodes.forEach((node, i) => {
      const angle = (i / nodes.length) * Math.PI * 2;
      const ringOffset = (i % 2) * 20;
      newPositions.set(node.id, {
        x: centerX + Math.cos(angle) * (radius - ringOffset),
        y: centerY + Math.sin(angle) * (radius - ringOffset)
      });
    });
    positionsRef.current = newPositions;

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      ctx.lineWidth = 0.5;
      ctx.strokeStyle = '#000';
      edges.forEach(edge => {
        const from = newPositions.get(edge.from);
        const to = newPositions.get(edge.to);
        if (from && to) {
          ctx.beginPath();
          ctx.moveTo(from.x, from.y);
          ctx.lineTo(to.x, to.y);
          ctx.stroke();
        }
      });

      nodes.forEach(node => {
        const pos = newPositions.get(node.id);
        if (!pos) return;

        const isSelected = selectedNodeId === node.id;
        const color = isSelected ? '#FF3B30' : '#000';

        ctx.beginPath();
        ctx.arc(pos.x, pos.y, isSelected ? 6 : 3, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        
        if (isSelected) {
          ctx.font = '700 10px Helvetica, sans-serif';
          ctx.fillStyle = '#000';
          const label = (node.name || node.id).toUpperCase();
          ctx.fillText(label, pos.x + 10, pos.y + 4);
        }
      });
    };

    draw();
  }, [graph, selectedNodeId]);

  const handleCanvasClick = (e: React.MouseEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    let nearestId = null;
    let minDist = 15;

    positionsRef.current.forEach((pos, id) => {
      const dist = Math.hypot(pos.x - x, pos.y - y);
      if (dist < minDist) {
        minDist = dist;
        nearestId = id;
      }
    });

    setSelectedNodeId(nearestId);
  };

  const handleTrace = async () => {
    if (!selectedNodeId) return;
    setTracing(true);
    setTraceResult('INIT_TRACE...');
    const result = await fetchData(`/api/trace?symbol=${encodeURIComponent(selectedNodeId)}&direction=both&maxDepth=4`);
    setTraceResult(JSON.stringify(result, null, 2));
    setTracing(false);
  };

  const selectedNode = useMemo(() => 
    graph?.nodes.find(n => n.id === selectedNodeId) || null
  , [graph, selectedNodeId]);

  if (loading && !summary) {
    return (
      <div className="h-screen flex items-center justify-center bg-white font-sans font-bold uppercase tracking-widest text-xs">
        <div className="flex flex-col items-center gap-6">
          <div className="w-12 h-12 bg-black animate-spin" />
          <p>System_Initialization...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col font-sans heavy-top-border">
      <div className="flex-1 grid grid-cols-[80px_1fr_340px] overflow-hidden">
        
        {/* Left Nav (Stark Sidebar) */}
        <aside className="border-r border-black flex flex-col items-center justify-between py-10">
          <div className="font-black text-2xl">[X]</div>
          <div className="vertical-text font-bold text-[10px] tracking-[0.2em] text-neutral-400">
            SYSTEM_ANALYSIS_MOD_V4.0
          </div>
          <div className="font-bold text-[10px]">2024</div>
        </aside>

        {/* Center Content Area */}
        <main className="flex flex-col overflow-hidden relative">
          <div className="p-12 flex flex-col gap-2">
            <div className="flex gap-4 mb-4">
              <span className="px-3 py-1 border border-black font-black text-[10px]">01_INTERACTIVE</span>
              <span className="px-3 py-1 bg-black text-white font-black text-[10px]">CORTEX_CORE</span>
            </div>
            
            <h1 className="massive-heading">CORTEX<br/>ANALYTICS</h1>
            
            <div className="flex justify-between items-start mt-12 gap-20">
              <p className="font-medium text-lg leading-tight max-w-sm">
                A systematic mapping of repository architecture. Data-driven insights for technical overviews.
              </p>
              
              <div className="flex-1 max-w-md">
                <div className="flex justify-between text-[10px] font-black uppercase mb-1">
                  <span>Efficiency Index</span>
                  <span>74%</span>
                </div>
                <div className="h-1 w-full bg-neutral-200 relative overflow-hidden">
                  <motion.div 
                    initial={{ width: 0 }}
                    animate={{ width: '74%' }}
                    className="absolute h-full bg-black"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex-1 bg-neutral-50 border-t border-black relative group overflow-hidden">
            <div className="absolute inset-0 graph-grid pointer-events-none opacity-50" />
            
            <div className="absolute top-6 left-6 z-10 flex gap-2">
               <div className="bg-white border border-black p-1 flex">
                 <input 
                  type="text" 
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="SEARCH_SYMBOLS..."
                  className="bg-transparent text-[11px] font-bold px-3 py-1.5 focus:outline-none w-48 uppercase"
                 />
                 <div className="bg-black text-white p-1.5 px-3 flex items-center">
                    <Search className="w-3 h-3" />
                 </div>
               </div>
            </div>

            <canvas 
              ref={canvasRef}
              onClick={handleCanvasClick}
              className="w-full h-full cursor-crosshair"
            />

            <div className="absolute bottom-6 left-6 z-10">
              <div className="bg-white border border-black p-6 py-4 flex flex-col gap-1">
                <div className="font-black text-[10px] text-neutral-400">GRAPH_METRICS</div>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-black">{graph?.returned.nodes || 0}</span>
                  <span className="text-[10px] font-bold opacity-30">/ {graph?.total.nodes || 0} NODES</span>
                </div>
              </div>
            </div>
          </div>
        </main>

        {/* Right Data Pane */}
        <aside className="bg-neutral-50 border-l border-black overflow-y-auto custom-scrollbar flex flex-col">
          <div className="p-8 space-y-10 flex-1">
            
            {/* Real Stats */}
            <div className="space-y-6">
              {[
                { label: 'Total Nodes', value: summary?.counts.nodes.toLocaleString() },
                { label: 'Edge Count', value: summary?.counts.edges.toLocaleString() },
                { label: 'Active Facts', value: summary?.counts.facts.toLocaleString() },
              ].map(stat => (
                <div key={stat.label} className="border-b border-neutral-300 pb-4">
                  <div className="text-[10px] font-black text-neutral-400 mb-1">{stat.label.toUpperCase()}</div>
                  <div className="text-4xl font-bold font-mono tracking-tighter">{stat.value}</div>
                </div>
              ))}
            </div>

            {/* Selected Node Card */}
            <div className="bg-black text-white p-6 relative overflow-hidden">
               <div className="text-[10px] font-black text-neutral-500 mb-6 border-b border-white/20 pb-2">DATA_PANE_SYMBOLOGY</div>
               {selectedNode ? (
                 <div className="space-y-6">
                    <div className="space-y-1">
                      <h3 className="text-2xl break-all">{selectedNode.name || selectedNode.id}</h3>
                      <p className="text-[10px] font-bold opacity-50 uppercase tracking-widest">{selectedNode.type} / {selectedNode.semantic?.role || 'INTERNAL'}</p>
                    </div>
                    <p className="text-[11px] opacity-70 leading-relaxed font-mono">
                      Location Target: {selectedNode.file || selectedNode.location?.file || 'UNSPECIFIED'}
                    </p>
                    <button 
                      onClick={handleTrace}
                      disabled={tracing}
                      className="w-full bg-[#FF3B30] text-white p-4 text-[11px] font-black uppercase tracking-widest hover:bg-red-700 transition-colors disabled:opacity-50"
                    >
                      {tracing ? 'EXECUTING...' : 'INIT_TRACE_ANALYSIS'}
                    </button>
                    {traceResult && (
                      <div className="mt-4 p-4 bg-white/5 border border-white/10 rounded text-[9px] font-mono text-teal-400 overflow-auto max-h-40 custom-scrollbar">
                        {traceResult}
                      </div>
                    )}
                 </div>
               ) : (
                 <div className="h-40 flex flex-col items-center justify-center text-center opacity-40">
                    <Box className="w-8 h-8 mb-4" />
                    <p className="text-[10px] font-bold uppercase tracking-widest">Select Node For Analysis</p>
                 </div>
               )}
            </div>

            {/* Secondary insights */}
            <div className="space-y-4 pt-10">
               <h4 className="text-[10px] font-black text-neutral-400 border-b border-neutral-200 pb-2">ARCH_SYNTHESIS</h4>
               <div className="text-[11px] font-medium leading-relaxed uppercase opacity-70">
                 {summary?.architecture || 'Calculating semantic relationships for synthesis output...'}
               </div>
            </div>
          </div>

          <footer className="p-8 py-6 border-t border-black bg-black text-white flex justify-between items-center text-[10px] font-black tracking-widest">
            <div className="flex items-center gap-3">
              <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
              STATUS: OPTIMAL
            </div>
            <div className="opacity-50">SESSION_08:21:54</div>
          </footer>
        </aside>
      </div>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #000;
        }
      `}</style>
    </div>
  );
}
