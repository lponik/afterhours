"""Independent NumPy/SciPy reference validation, plots and equal-reference listening assets."""
from pathlib import Path
import json,base64,math,argparse,time,os
os.environ.setdefault("MPLCONFIGDIR","/tmp/afterhours-mpl")
os.environ.setdefault("XDG_CACHE_HOME","/tmp/afterhours-cache")
import numpy as np
from scipy import signal
from scipy.io import wavfile
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
p=argparse.ArgumentParser();p.add_argument('--native',default='work/browser-native.json');p.add_argument('--out',default='docs/v3-diagnostics');args=p.parse_args();out=Path(args.out);out.mkdir(parents=True,exist_ok=True)
root=Path('public/acoustics');manifest=json.loads((root/'manifest.json').read_text());fs=48000

def decode(raw):
 h=np.frombuffer(raw,dtype='<u4',count=4);assert h[0]==0x52494841 and h[1]==1
 return int(h[2]),np.frombuffer(raw,dtype='<f4',offset=16).reshape(4,int(h[3])).copy()
def read(name):return decode((root/name).read_bytes())[1]
def pink_power(ir):
 n=2**math.ceil(math.log2(ir.shape[-1]));h=np.fft.rfft(ir,n=n);k=np.arange(math.ceil(30*n/fs),min(n//2,math.floor(16000*n/fs)));return float(np.sum(abs(h[:,k])**2/k)/(np.sum(1/k)*2))
def convolve(x,h):
 return np.stack([signal.fftconvolve(x[:,0],h[0])+signal.fftconvolve(x[:,1],h[2]),signal.fftconvolve(x[:,0],h[1])+signal.fftconvolve(x[:,1],h[3])],axis=-1)
def edc(x):
 e=np.cumsum(np.square(x,dtype=np.float64)[::-1])[::-1];return 10*np.log10(np.maximum(e/max(1e-20,e[0]),1e-12))
full=read('palma-center-48000.bin');components={name:read(f'center-{name}-48000.bin') for name in ['direct','early','late']};report={'kind':'model and digital-chain diagnostics; not physical venue measurements','sampleRate':fs,'calibration':manifest['calibration']['48000'],'nativeChecks':{},'positions':[],'decay':[]}
if Path(args.native).exists():
 native=json.loads(Path(args.native).read_text());rate,v3=decode(base64.b64decode(native['v3']));assert rate==fs
 err=float(np.max(abs(v3-full)));assert err<3e-6
 report['nativeChecks']={k:v for k,v in native.items() if k not in ['v2','v3']};report['nativeChecks']['scipyAssetVsNativeMaxSampleError']=err
 _,v2=decode(base64.b64decode(native['v2']))
else:v2=None
for a in manifest['assets']:
 if a['sampleRate']!=fs:continue
 h=read(a['file']);g=manifest['calibration']['48000']['gain'];report['positions'].append({'position':a['positionId'],'pinkRelativeDb':10*math.log10(pink_power(h)*g*g),'directToReflectedEnergyDb':10*math.log10(a['directEnergy']/(a['earlyEnergy']+a['lateEnergy'])),'paths':a['paths'],'generationMs':a['generationMs'],'assetBytes':a['bytes']})
# Signal suite exercises the complete numerical convolution matrix, not a mono shortcut.
rng=np.random.default_rng(1977);duration=8;t=np.arange(fs*duration)/fs
white=rng.standard_normal(len(t));pink_freq=np.fft.rfft(white);freq=np.fft.rfftfreq(len(t),1/fs);pink_freq/=np.sqrt(np.maximum(20,freq));pink=np.fft.irfft(pink_freq,n=len(t));pink/=max(1e-9,np.std(pink))
pink_r_freq=np.fft.rfft(rng.standard_normal(len(t)))/np.sqrt(np.maximum(20,freq));pink_r=np.fft.irfft(pink_r_freq,n=len(t));pink_r/=np.std(pink_r)
sweep=signal.chirp(t,f0=25,f1=18000,t1=duration,method='logarithmic')*signal.windows.tukey(len(t),.1)
beat=t%.5;kick=np.sin(2*np.pi*(52*beat+5*(1-np.exp(-beat*25))))*np.exp(-beat*17);bass=np.sin(2*np.pi*43*t)*(.2+.15*np.sin(2*np.pi*2*t));hats=white*.035*np.exp(-(t%.25)*45);left=.26*kick+bass*.2+hats+.04*np.sin(2*np.pi*330*t);right=.26*kick+bass*.2+hats+.04*np.sin(2*np.pi*440*t)
fixtures={'groove':np.stack([left,right],-1),'pink':np.stack([pink*.12,pink_r*.12],-1),'sweep':np.stack([sweep*.12,np.roll(sweep,fs//2)*.12],-1),'white':np.stack([white*.08,rng.standard_normal(len(t))*.08],-1),'bass60':np.stack([np.sin(2*np.pi*60*t)*.12]*2,-1),'stereo':np.stack([np.sin(2*np.pi*330*t)*.1,np.sin(2*np.pi*440*t)*.1],-1)}
# Match every condition using the SAME center pink-noise reference. Never normalize positions/music continuously.
variants={'dry':None,'v3-direct':components['direct'],'v3-direct-early':components['direct']+components['early'],'v3-full':full}
if v2 is not None:variants['v2-legacy']=v2
preamp=10**(-6/20);measurements={};grooves={}
for name,x in fixtures.items():wavfile.write(out/f'input-{name}.wav',fs,x.astype(np.float32))
for name,h in components.items():wavfile.write(out/f'ir-center-{name}-LL-LR-RL-RR.wav',fs,h.T)
wavfile.write(out/'ir-center-full-LL-LR-RL-RR.wav',fs,full.T)
for label,ir in variants.items():
 gain=1 if ir is None else 1/math.sqrt(pink_power(ir));measurements[label]={'referenceGain':gain,'referenceGainDb':20*math.log10(gain)}
 for fixture in ['groove','pink','sweep']:
  x=fixtures[fixture];start=time.perf_counter();y=x.copy() if ir is None else convolve(x,ir);y*=gain*preamp
  if fixture=='groove':grooves[label]=y
  wavfile.write(out/f'{fixture}-{label}.wav',fs,y.astype(np.float32));measurements[label][fixture]={'samplePeak':float(abs(y).max()),'rms':float(np.sqrt(np.mean(y*y))),'fourTimesOversampledPeakEstimate':float(abs(signal.resample_poly(y,4,1,axis=0)).max()),'offlineConvolutionMs':(time.perf_counter()-start)*1000}
report['listeningConditions']=measurements
# A separate static program-RMS matched audition, only attenuation and one gain for both ears.
levels={k:float(np.sqrt(np.mean(y[:len(t)]**2))) for k,y in grooves.items()};target=min(levels.values());report['programRmsMatch']={}
for label,y in grooves.items():
 gain=target/levels[label];wavfile.write(out/f'audition-groove-{label}.wav',fs,(y*gain).astype(np.float32));report['programRmsMatch'][label]={'gainDb':20*math.log10(gain),'activeProgramRms':target}
# Frequency/phase/group delay and component energy plots from actual generated IRs.
fig,axes=plt.subplots(3,1,figsize=(11,9),layout='constrained');n=131072;f=np.fft.rfftfreq(n,1/fs)
for name,h in {'direct':components['direct'],'direct + early':components['direct']+components['early'],'full':full}.items():
 H=np.fft.rfft(h[0],n);mag=20*np.log10(np.maximum(1e-10,abs(H)));phase=np.unwrap(np.angle(H));gd=-np.gradient(phase)/(2*np.pi*(f[1]-f[0]))*1000;valid=(f>=25)&(f<20000)
 axes[0].semilogx(f[valid],mag[valid],label=name,linewidth=.8);axes[1].semilogx(f[valid],phase[valid],linewidth=.7,label=name);gd[mag<mag.max()-45]=np.nan;axes[2].semilogx(f[valid],gd[valid],linewidth=.6,label=name)
for ax,label in zip(axes,['LL magnitude · dB re unit input','LL unwrapped phase · radians','LL group delay · ms (deep nulls masked)']):ax.set_ylabel(label);ax.grid(True,alpha=.2);ax.set_xlim(25,20000)
axes[0].legend();axes[2].set_ylim(-25,150);axes[2].set_xlabel('Hz');fig.suptitle('Palma V3 — simulated venue + measured KEMAR HRTF; uncalibrated LL path');fig.savefig(out/'transfer-phase-delay.png',dpi=150);plt.close(fig)
fig,axes=plt.subplots(2,1,figsize=(11,7),layout='constrained');tt=np.arange(full.shape[1])/fs
for name,h in components.items():axes[0].plot(tt,h[0],label=name,linewidth=.65)
axes[0].set_xlim(0,.3);axes[0].set_ylabel('LL impulse amplitude');axes[0].legend();axes[0].grid(alpha=.2)
for band in [63,125,250,500,1000,2000,4000,8000]:
 sos=signal.butter(3,[band/np.sqrt(2),band*np.sqrt(2)],btype='bandpass',fs=fs,output='sos');filtered=signal.sosfilt(sos,components['late'][0]);curve=edc(filtered);mask=(curve< -5)&(curve> -25);slope=np.polyfit(tt[mask],curve[mask],1)[0] if mask.sum()>10 else float('nan');t60=-60/slope if np.isfinite(slope) and slope<0 else None;report['decay'].append({'bandHz':band,'modelTailT20ExtrapolatedT60Seconds':t60});axes[1].plot(tt,curve,label=f'{band} Hz',linewidth=.8)
axes[1].set_xlim(0,.7);axes[1].set_ylim(-65,0);axes[1].set_ylabel('Late-only Schroeder energy decay · dB');axes[1].set_xlabel('seconds');axes[1].legend(ncol=4);axes[1].grid(alpha=.2);fig.suptitle('Actual generated component impulses and band-filtered tail decay (not measured room RT60)');fig.savefig(out/'impulses-decay.png',dpi=150);plt.close(fig)
fig,ax=plt.subplots(figsize=(10,4),layout='constrained');positions=report['positions'];ax.bar([a['position'] for a in positions],[a['pinkRelativeDb'] for a in positions],color='#5a8b6a');ax.axhline(0,color='#555',linewidth=.8);ax.set_ylabel('dB vs center, same fixed venue gain');ax.set_title('Position coverage retained — independent stereo pink-noise reference');ax.tick_params(axis='x',rotation=25);fig.savefig(out/'position-levels.png',dpi=150);plt.close(fig)
# Verify convolution against scipy.signal.convolve(method="direct") for an independent short matrix.
x=fixtures['stereo'][:32];short=full[:,:1024];reference=np.stack([signal.convolve(x[:,0],short[0],method='direct')+signal.convolve(x[:,1],short[2],method='direct'),signal.convolve(x[:,0],short[1],method='direct')+signal.convolve(x[:,1],short[3],method='direct')],-1);numeric=convolve(x,short);report['scipyMatrixDirectVsFFTMaxError']=float(np.max(abs(reference-numeric)));assert report['scipyMatrixDirectVsFFTMaxError']<1e-9
# Independent-source superposition is checked before plotting magnitude.
source_manifest=out/'sources/manifest.json'
if source_manifest.exists():
 sm=json.loads(source_manifest.read_text());source_ir={a['speaker']['id']:decode((out/'sources'/a['file']).read_bytes())[1] for a in sm['sources']};summed=sum(source_ir.values());error=float(abs(summed-components['direct']).max());assert error<1e-6
 report['individualSourceDirectSumMaxError']=error
 fig,ax=plt.subplots(figsize=(11,4),layout='constrained');f=np.fft.rfftfreq(131072,1/fs);subsum=np.zeros_like(full)
 for a in sm['sources']:
  if a['speaker']['type']!='sub':continue
  h=source_ir[a['speaker']['id']];subsum+=h;H=np.fft.rfft(h[0],131072);ax.semilogx(f,20*np.log10(np.maximum(1e-12,abs(H))),label=a['speaker']['id'],linewidth=.7)
 coherent=np.fft.rfft(subsum[0],131072);ax.semilogx(f,20*np.log10(np.maximum(1e-12,abs(coherent))),label='coherent pressure sum',linewidth=1.8,color='black');ax.set_xlim(25,250);ax.set_ylim(-75,-10);ax.grid(alpha=.2);ax.legend(ncol=3);ax.set_xlabel('Hz');ax.set_ylabel('dB re unit left input');ax.set_title('Center direct subs — sum complex pressure before taking magnitude');fig.savefig(out/'source-coherence.png',dpi=150);plt.close(fig)
(out/'report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps({'positions':len(positions),'nativeSampleError':report['nativeChecks'].get('scipyAssetVsNativeMaxSampleError'),'scipyMatrixError':report['scipyMatrixDirectVsFFTMaxError'],'listeningVariants':list(variants),'plots':3},indent=2))
