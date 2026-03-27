import React, { useState, useEffect, useRef } from 'react';
import { Play, RotateCcw, Info, Dna, Microscope, MousePointer2, AlertCircle, CheckCircle2, Sliders, Waves, BarChart2 } from 'lucide-react';

// Helper for generating normally distributed numbers (Box-Muller transform)
const randomGaussian = (mean, stdev) => {
    let u = 1 - Math.random();
    let v = Math.random();
    let z = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
    return z * stdev + mean;
};

const VPlotSimulator = () => {
  const [mode, setMode] = useState('nucleosome');
  const [fragments, setFragments] = useState([]);
  const [isAnimating, setIsAnimating] = useState(false);
  const [selectedPoint, setSelectedPoint] = useState(null);
  const noiseLevel = 0.10; // Fixed 10% cellular heterogeneity
  const [usePeriodicity, setUsePeriodicity] = useState(true);
  const [useAtacBias, setUseAtacBias] = useState(true);
  const [tfSize, setTfSize] = useState(20);

  const maxY = 250;

  const configs = {
    naked: {
      label: "Naked DNA",
      range: 200,
      obstacles: [],
      color: "bg-gray-200",
      plotColor: "bg-slate-600",
      desc: "No protein bound. Enzymes can cleave anywhere."
    },
    TF: {
      label: "Transcription Factor",
      range: 200,
      obstacles: [{ pos: 0, width: tfSize, type: 'TF' }],
      color: "bg-blue-500",
      plotColor: "bg-blue-600",
      desc: "Single TF. Creates one sharp V-shaped pattern due to steric hindrance."
    },
    nucleosome: {
      label: "Single Nucleosome",
      range: 200,
      obstacles: [{ pos: 0, width: 147, type: 'nuc' }],
      color: "bg-amber-500",
      plotColor: "bg-amber-600",
      desc: "Single Nucleosome (large footprint, ~147bp). 'V' floats high up."
    },
    phased: {
      label: "Phased Nucleosomes",
      range: 600,
      obstacles: [
        { pos: 0, width: 147, type: 'nuc' },
        { pos: 200, width: 147, type: 'nuc' },
        { pos: -200, width: 147, type: 'nuc' },
        { pos: 400, width: 147, type: 'nuc' },
        { pos: -400, width: 147, type: 'nuc' }
      ],
      color: "bg-amber-500",
      plotColor: "bg-amber-600",
      desc: "Multiple nucleosomes spaced regularly (~200bp apart). Shows periodic V patterns."
    }
  };

  const currentConfig = configs[mode];

  const checkPhysicalValidity = (mid, len, currentMode) => {
    const config = configs[currentMode];
    const start = mid - (len / 2);
    const end = mid + (len / 2);

    for (let obs of config.obstacles) {
        const halfWidth = obs.width / 2;
        const obsStart = obs.pos - halfWidth;
        const obsEnd = obs.pos + halfWidth;

        const startInside = start > obsStart && start < obsEnd;
        const endInside = end > obsStart && end < obsEnd;

        if (startInside || endInside) return false;
    }
    return true;
  };

  const handleGenerate = () => {
    setIsAnimating(true);
    const newFragments = [];
    const batchSize = 350;
    const range = currentConfig.range;

    for (let i = 0; i < batchSize; i++) {
      let accepted = false;
      let attempts = 0;
      let start, mid, len, end;

      while (!accepted && attempts < 150) {
        attempts++;
        mid = (Math.random() * range * 2) - range;

        // ATAC-seq Library Size Bias
        if (useAtacBias) {
            let validLen = false;
            while (!validLen) {
                // Bimodal Mixture Model
                const isSubNuc = Math.random() < 0.65;
                len = isSubNuc ? randomGaussian(55, 25) : randomGaussian(190, 40);

                if (len >= 20 && len <= maxY) {
                    validLen = true;
                }
            }
        } else {
            len = Math.floor(Math.random() * (maxY - 20)) + 20;
        }

        start = mid - (len / 2);
        end = mid + (len / 2);

        const isPhysicallyValid = checkPhysicalValidity(mid, len, mode);
        let passesNoise = isPhysicallyValid || Math.random() < noiseLevel;
        let passesPeriodicity = true;

        if (usePeriodicity) {
            const helixPeriod = 10.5;
            const getProb = (pos) => {
                const phase = Math.cos((pos * 2 * Math.PI) / helixPeriod);
                return (phase + 1) / 2 * 0.8 + 0.2;
            };

            const probStart = getProb(start);
            const probEnd = getProb(end);

            if (Math.random() > (probStart * probEnd)) {
                passesPeriodicity = false;
            }
        }

        if (passesNoise && passesPeriodicity) {
            accepted = true;
            newFragments.push({ mid, len, id: Math.random(), isNoise: !isPhysicallyValid });
        }
      }
    }
    setFragments(prev => [...prev, ...newFragments]);
    setTimeout(() => setIsAnimating(false), 200);
  };

  const handlePlotClick = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const range = currentConfig.range;
    const rangeWidth = range * 2;

    const mid = ((x / rect.width) * rangeWidth) - range;
    const len = ((rect.height - y) / rect.height) * maxY;

    const valid = checkPhysicalValidity(mid, len, mode);
    setSelectedPoint({ mid, len, valid });
  };

  const clearData = () => {
    setFragments([]);
    setSelectedPoint(null);
  };

  useEffect(() => {
    clearData();
  }, [mode, tfSize]);

  const getLeftPercent = (val) => {
      const range = currentConfig.range;
      return ((val + range) / (range * 2)) * 100;
  };

  // Generate Marginal Histogram Data
  const binSize = 3;
  const numBins = Math.ceil(maxY / binSize);
  const bins = new Array(numBins).fill(0);
  fragments.forEach(f => {
      const binIdx = Math.floor(f.len / binSize);
      if (binIdx >= 0 && binIdx < numBins) bins[binIdx]++;
  });
  const maxBin = Math.max(...bins, 1);

  return (
    <div className="flex flex-col w-full max-w-6xl mx-auto p-4 bg-slate-50 rounded-xl shadow-lg min-h-screen font-sans text-slate-800">

      <div className="mb-6 border-b pb-4 border-slate-200">
        <h1 className="text-2xl font-bold flex items-center gap-2 text-indigo-900">
          <Dna className="w-8 h-8 text-indigo-600" />
          Genomics V-Plot Explorer
        </h1>
        <p className="text-slate-600 mt-2">
          Visualize how physical steric hindrance and library bias create patterns in ATAC-seq data.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">

        {/* Left: Controls */}
        <div className="bg-white p-4 rounded-lg shadow-sm border border-slate-200 space-y-5 h-fit">
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-3">1. Select Scenario</label>
            <div className="space-y-2">
              {Object.keys(configs).map((k) => (
                <button
                  key={k}
                  onClick={() => setMode(k)}
                  className={`w-full text-left px-4 py-3 rounded-md border transition-all ${
                    mode === k
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700 ring-1 ring-indigo-500'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="font-medium">{configs[k].label}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4 pt-2 border-t border-slate-100">
            {mode === 'TF' && (
                <div className="bg-slate-50 p-3 rounded border border-slate-200">
                    <label className="flex items-center justify-between text-sm font-semibold text-slate-700 mb-2">
                        <span className="flex items-center gap-2"><Sliders size={14}/> TF Footprint Size</span>
                        <span className="text-indigo-600">{tfSize} bp</span>
                    </label>
                    <input
                        type="range" min="5" max="20" step="1"
                        value={tfSize} onChange={(e) => setTfSize(parseInt(e.target.value))}
                        className="w-full h-2 bg-slate-300 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                    />
                </div>
            )}

            <button
                onClick={() => setUseAtacBias(!useAtacBias)}
                className={`w-full flex items-center justify-between p-3 rounded border transition-all ${
                    useAtacBias ? 'bg-indigo-50 border-indigo-500 text-indigo-800' : 'bg-white border-slate-200 text-slate-600'
                }`}
            >
                <div className="flex items-center gap-2 font-semibold text-sm">
                    <BarChart2 size={16} />
                    ATAC-seq Library Bias
                </div>
                <div className={`w-10 h-5 rounded-full relative transition-colors ${useAtacBias ? 'bg-indigo-600' : 'bg-slate-300'}`}>
                     <div className={`absolute top-1 left-1 w-3 h-3 bg-white rounded-full transition-transform ${useAtacBias ? 'translate-x-5' : 'translate-x-0'}`}></div>
                </div>
            </button>

            <button
                onClick={() => setUsePeriodicity(!usePeriodicity)}
                className={`w-full flex items-center justify-between p-3 rounded border transition-all ${
                    usePeriodicity ? 'bg-indigo-50 border-indigo-500 text-indigo-800' : 'bg-white border-slate-200 text-slate-600'
                }`}
            >
                <div className="flex items-center gap-2 font-semibold text-sm">
                    <Waves size={16} />
                    Helical Periodicity
                </div>
                <div className={`w-10 h-5 rounded-full relative transition-colors ${usePeriodicity ? 'bg-indigo-600' : 'bg-slate-300'}`}>
                     <div className={`absolute top-1 left-1 w-3 h-3 bg-white rounded-full transition-transform ${usePeriodicity ? 'translate-x-5' : 'translate-x-0'}`}></div>
                </div>
            </button>
          </div>

          <div>
            <button
              onClick={handleGenerate}
              className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-3 rounded-md font-medium transition-colors shadow-sm active:transform active:scale-95"
            >
              <Play size={18} />
              Sequence DNA
            </button>
            <p className="text-xs text-slate-400 mt-2 text-center">
              (Click multiple times to build density)
            </p>
          </div>

          <button
            onClick={clearData}
            className="w-full flex items-center justify-center gap-2 text-slate-500 hover:text-red-600 px-4 py-2 rounded-md text-sm transition-colors"
          >
            <RotateCcw size={14} /> Reset Data
          </button>
        </div>

        {/* Right: Visualization Area */}
        <div className="lg:col-span-2 space-y-6">

          {/* Combined Visualization Area */}
          <div className="bg-white p-6 rounded-lg shadow-sm border border-slate-200 relative select-none">
             <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-4 flex items-center justify-between">
                <span className="flex items-center gap-2"><Microscope size={16} /> V-Plot & Physical Reality</span>
                <div className="flex gap-3 items-center">
                    <span className="text-xs font-mono bg-slate-100 px-2 py-1 rounded">Scale: ±{currentConfig.range}bp</span>
                    {selectedPoint && (
                        <span className="text-xs normal-case font-mono text-slate-500">
                            Sel: {Math.round(selectedPoint.mid)}bp / {Math.round(selectedPoint.len)}bp
                        </span>
                    )}
                    {selectedPoint && (
                        <span className={`text-xs font-bold px-2 py-1 rounded flex items-center gap-1 ${selectedPoint.valid ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                        {selectedPoint.valid ? <CheckCircle2 size={14}/> : <AlertCircle size={14}/>}
                        {selectedPoint.valid ? "Valid" : "Clash"}
                        </span>
                    )}
                    <span className="text-xs normal-case bg-slate-100 px-2 py-1 rounded text-slate-600">Reads: {fragments.length}</span>
                </div>
            </h3>

            <div className="flex flex-row items-stretch w-full">
                {/* Main Interactive Plot Area */}
                <div
                    className="relative flex-1 border-l border-b border-slate-300 bg-white cursor-crosshair overflow-hidden group"
                    onClick={handlePlotClick}
                    style={{ aspectRatio: `${currentConfig.range * 2} / ${maxY}` }}
                >
                  {!selectedPoint && fragments.length === 0 && (
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-30">
                          <span className="text-slate-300 flex items-center gap-2 bg-white/80 px-4 py-2 rounded-full shadow-sm">
                              <MousePointer2 size={20} /> Generate data or click to test geometry
                          </span>
                      </div>
                  )}

                  {/* Capture Limit Dropoff Region (<20bp) */}
                  <div className="absolute w-full bg-slate-100/80 pointer-events-none z-0" style={{ bottom: 0, height: `${(20 / maxY) * 100}%` }}></div>
                  <div className="absolute w-full border-t border-slate-400 border-dashed pointer-events-none z-10" style={{ bottom: `${(20 / maxY) * 100}%` }}>
                      <div className="absolute left-2 bottom-0 text-[10px] text-slate-500 font-medium bg-white/80 px-1 translate-y-1/2 rounded">
                          &lt;20bp Dropoff
                      </div>
                  </div>

                  {/* Grid Lines */}
                  <div className="absolute inset-0 grid grid-cols-4 pointer-events-none opacity-10">
                     <div className="border-r border-slate-900"></div>
                     <div className="border-r border-slate-900"></div>
                     <div className="border-r border-slate-900"></div>
                     <div className="border-r border-slate-900"></div>
                  </div>

                  {/* Data Points */}
                  {fragments.map((f) => {
                    const left = getLeftPercent(f.mid);
                    const bottom = (f.len / maxY) * 100;
                    return (
                      <div
                        key={f.id}
                        className={`absolute rounded-full opacity-60 mix-blend-multiply w-[2px] h-[2px] pointer-events-none
                            ${f.isNoise ? 'bg-slate-400' : currentConfig.plotColor}
                        `}
                        style={{ left: `${left}%`, bottom: `${bottom}%`, transform: 'translate(-50%, 50%)' }}
                      />
                    );
                  })}

                  {/* Ghost Fragment UI */}
                  {selectedPoint && (
                      <div className="absolute w-4 h-4 border-2 border-black rounded-full shadow-lg z-30 flex items-center justify-center pointer-events-none transform -translate-x-1/2 translate-y-1/2"
                        style={{ left: `${getLeftPercent(selectedPoint.mid)}%`, bottom: `${(selectedPoint.len / maxY) * 100}%` }}>
                          <div className={`w-1.5 h-1.5 rounded-full ${selectedPoint.valid ? 'bg-green-500' : 'bg-red-500'}`}></div>
                      </div>
                  )}
                  {selectedPoint && (
                      <>
                        <div className="absolute bg-slate-400/30 w-px h-full pointer-events-none" style={{ left: `${getLeftPercent(selectedPoint.mid)}%` }}></div>
                        <div className="absolute bg-slate-400/30 h-px w-full pointer-events-none" style={{ bottom: `${(selectedPoint.len / maxY) * 100}%` }}></div>
                      </>
                  )}

                  {/* Y-Axis Label */}
                  <div className="absolute bottom-0 left-0 transform -translate-x-full rotate-270 text-xs text-slate-500 mb-16 -ml-6 whitespace-nowrap origin-bottom-left">
                    Fragment Length (bp)
                  </div>
                </div>

                {/* External Marginal Histogram */}
                <div className="relative w-24 md:w-32 flex-shrink-0 ml-4 border-b border-slate-300 pointer-events-none">
                    {fragments.length > 0 && (
                        <div className="absolute -top-6 left-0 text-[10px] text-slate-400 font-medium uppercase tracking-wider whitespace-nowrap">
                            Length Dist.
                        </div>
                    )}
                    {bins.map((count, i) => {
                        if (count === 0) return null;
                        return (
                             <div key={i} className="absolute left-0 bg-slate-400" style={{
                                 bottom: `${(i * binSize / maxY) * 100}%`,
                                 height: `${(binSize / Math.max(maxY, 1)) * 100}%`,
                                 width: `${(count / maxBin) * 100}%`,
                                 transformOrigin: 'left'
                             }}></div>
                        )
                    })}
                </div>
            </div>

            {/* X-Axis Labels Container */}
            <div className="flex flex-row w-full mt-1 mb-4">
                <div className="flex-1 flex justify-between text-xs text-slate-400 px-1 relative">
                   <span>-{currentConfig.range}</span>
                   <span className="absolute left-1/2 transform -translate-x-1/2">Fragment Midpoint (bp)</span>
                   <span>+{currentConfig.range}</span>
                </div>
                <div className="w-24 md:w-32 ml-4 flex-shrink-0"></div>
            </div>

            {/* Aligned Physical Reality (DNA Strand) */}
            <div className="flex flex-row w-full">
                <div className="relative flex-1 h-24 flex items-center justify-center bg-slate-50 rounded-md overflow-hidden border border-slate-200">
                  <div className="absolute w-full h-1 bg-slate-400 top-1/2 transform -translate-y-1/2 z-0"></div>

                  {usePeriodicity && (
                      <div className="absolute w-full h-full opacity-10 pointer-events-none overflow-hidden">
                           <div className="absolute top-1/2 left-0 w-full h-4 -mt-2 bg-repeat-x" style={{
                               backgroundImage: 'linear-gradient(90deg, transparent 50%, #000 50%)',
                               backgroundSize: `${(10.5 / (currentConfig.range * 2)) * 100}% 100%`
                           }}></div>
                      </div>
                  )}

                  {/* Align Ticks with grid */}
                  <div className="absolute w-full h-full z-0 opacity-30">
                    <div className="absolute top-1/2 h-full w-px bg-slate-500 transform -translate-y-1/2 left-1/4"></div>
                    <div className="absolute top-1/2 h-full w-px bg-slate-500 transform -translate-y-1/2 left-2/4"></div>
                    <div className="absolute top-1/2 h-full w-px bg-slate-500 transform -translate-y-1/2 left-3/4"></div>
                  </div>

                  {currentConfig.obstacles.map((obs, idx) => {
                     const leftPct = getLeftPercent(obs.pos);
                     const widthPct = (obs.width / (currentConfig.range * 2)) * 100;
                     return (
                        <div
                            key={idx}
                            className={`absolute top-1/2 transform -translate-x-1/2 -translate-y-1/2 transition-all duration-500 flex items-center justify-center text-white font-bold text-xs shadow-md z-10
                            ${obs.type === 'TF' ? 'rounded-sm bg-blue-500' : 'rounded-full bg-amber-500 opacity-80'}
                            `}
                            style={{
                                left: `${leftPct}%`, width: `${widthPct}%`,
                                height: obs.type === 'TF' ? '32px' : `${Math.min(100, widthPct * 4)}px`,
                                minHeight: obs.type === 'nuc' ? '40px' : '32px', maxHeight: '90%'
                            }}
                        >
                            {widthPct > 10 && (obs.type === 'TF' ? 'TF' : 'Nuc')}
                        </div>
                     );
                  })}

                  {selectedPoint && (
                    <div className="absolute top-1/2 w-full h-full pointer-events-none z-20">
                        <div
                            className={`absolute h-3 top-1/2 transform -translate-y-1/2 rounded-full border shadow-sm transition-all duration-75
                                ${selectedPoint.valid ? 'bg-green-400/80 border-green-600' : 'bg-red-400/80 border-red-600 animate-pulse'}
                            `}
                            style={{
                                left: `${getLeftPercent(selectedPoint.mid - (selectedPoint.len/2))}%`,
                                width: `${(selectedPoint.len / (currentConfig.range * 2)) * 100}%`,
                                marginTop: '-15px'
                            }}
                        >
                             <div className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-white border border-slate-600 rounded-full"></div>
                             <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-1.5 h-1.5 bg-white border border-slate-600 rounded-full"></div>
                        </div>
                    </div>
                  )}
                </div>

                {/* Text Label aligned with Histogram */}
                <div className="w-24 md:w-32 ml-4 flex-shrink-0 flex items-center justify-start text-xs text-slate-400">
                    <div className="flex flex-col gap-1">
                        <span className="font-semibold text-slate-500 uppercase tracking-wide">Physical<br/>Reality</span>
                        {selectedPoint && !selectedPoint.valid && noiseLevel > 0 && (
                             <span className="text-red-500 leading-tight">Clash!<br/>(Noise)</span>
                        )}
                    </div>
                </div>
            </div>

          </div>

        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 text-sm">
         <div className="bg-indigo-50 p-4 rounded border border-indigo-100">
            <h4 className="font-bold text-indigo-800 mb-2 flex items-center gap-2">
               <Info size={16}/> Emergent Properties: The Sawtooth Pattern
            </h4>
            <p className="text-indigo-900 opacity-80 mb-2">
               Turn on both <strong>ATAC-seq Library Bias</strong> and <strong>Helical Periodicity</strong>, and generate a few thousand reads. Look at the right edge of the plot.
            </p>
            <p className="text-indigo-900 opacity-80">
               Notice how the marginal distribution histogram isn't smooth? It has <strong>jagged, 10 bp steps</strong>. We didn't explicitly program those steps into the length distribution! Because Tn5 prefers cutting the exposed face of the DNA helix (which restricts both start and end coordinates to a ~10.5 bp grid), the <em>difference</em> between those coordinates (the length) automatically clusters into ~10.5 bp increments, perfectly mirroring real empirical data.
            </p>
         </div>
      </div>

    </div>
  );
};

export default VPlotSimulator;
