"""Extract one licensed SOFA subject. Never normalize ears or directions separately."""
from pathlib import Path
import argparse,hashlib,json,math,urllib.request
import h5py,numpy as np
from scipy.signal import resample_poly
from scipy.ndimage import gaussian_filter1d
p=argparse.ArgumentParser();p.add_argument('--sofa',default='work/mit-kemar.sofa');p.add_argument('--source',default='https://sofacoustics.org/data/database/mit/mit_kemar_normal_pinna.sofa');p.add_argument('--out',default='public/acoustics');args=p.parse_args()
source=Path(args.sofa);source.parent.mkdir(parents=True,exist_ok=True)
if not source.exists():urllib.request.urlretrieve(args.source,source)
with h5py.File(source,'r') as h:
 ir=np.asarray(h['Data.IR'],dtype=np.float64);positions=np.asarray(h['SourcePosition'],dtype=np.float64);fs=int(h['Data.SamplingRate'][0]);delay=np.asarray(h['Data.Delay']);attrs={k:(v.decode() if isinstance(v,bytes) else str(v)) for k,v in h.attrs.items()}
 if h['SourcePosition'].attrs['Type']!=b'spherical':raise ValueError('Only spherical SOFA positions supported')
 if ir.ndim!=3 or ir.shape[1]!=2 or not np.isfinite(ir).all():raise ValueError('Expected finite two-ear HRIRs')
 if np.any(delay!=0):raise ValueError('External Data.Delay must be baked into HRIRs before import; not silently ignored')
 if 'without any usage restrictions' not in attrs.get('License',''):raise ValueError('Bundling requires reviewed license; this importer defaults to MIT KEMAR unrestricted data')
 onset=np.argmax(abs(ir)>np.max(abs(ir),axis=-1,keepdims=True)*.1,axis=-1);cut=max(0,int(onset.min())-8);ir=ir[:,:,cut:]
 front=np.argmin(np.sum(positions[:,:2]**2,axis=1));f=np.fft.rfftfreq(4096,1/fs);scale=1/float(np.sqrt(np.mean(abs(np.fft.rfft(ir[front],4096)[:,(f>200)&(f<1000)])**2)));ir*=scale
 # One common diffuse-field reference filter, derived from POWER, never phase-average HRIRs.
 nfft=32768;freq=np.fft.rfftfreq(nfft,1/fs);response=np.fft.rfft(ir,nfft,axis=-1)
 elevations=np.unique(positions[:,1]);weights=np.zeros(len(positions))
 for j,e in enumerate(elevations):
  lower=max(-90,e-(elevations[j+1]-e)/2) if j==0 else (elevations[j-1]+e)/2
  upper=90 if j==len(elevations)-1 else (e+elevations[j+1])/2
  mask=positions[:,1]==e;weights[mask]=(np.sin(np.deg2rad(upper))-np.sin(np.deg2rad(lower)))/mask.sum()
 diffuse=np.sqrt(np.average(np.mean(abs(response)**2,axis=1),axis=0,weights=weights))
 logf=np.linspace(np.log(20),np.log(fs/2),4096);logmag=np.interp(np.exp(logf),freq,np.log(np.maximum(diffuse,1e-9)));logmag=gaussian_filter1d(logmag,(np.log(2)/6)/(logf[1]-logf[0])/2.355)
 reference=np.exp(np.interp(np.clip(freq,20,18000),np.exp(logf),logmag));inverse=np.clip(1/reference,10**(-24/20),10**(36/20));cep=np.fft.irfft(np.log(inverse),nfft);minimum=np.zeros(nfft);minimum[0]=cep[0];minimum[1:nfft//2]=2*cep[1:nfft//2];minimum[nfft//2]=cep[nfft//2];eq=np.fft.irfft(np.exp(np.fft.rfft(minimum)),nfft)[:8192];eq[-512:]*=np.linspace(1,0,512)
 # Preserve the resampler's full impulse support with one shared 0.726 ms guard at every rate.
 eq=np.pad(eq,(32,0))
 actual=abs(np.fft.rfft(eq,nfft));mask=(freq>=25)&(freq<=18000);eq_error=float(np.max(abs(20*np.log10(np.maximum(actual[mask],1e-12)/inverse[mask]))))
 out=Path(args.out);out.mkdir(parents=True,exist_ok=True)
 meta={'id':'mit-kemar-normal-pinna','kind':'measured HRTF / simulated venue','subject':'KEMAR normal pinna, MIT 1994 measurements','source':args.source,'sourceSha256':hashlib.sha256(source.read_bytes()).hexdigest(),'license':attrs['License'],'citation':attrs['References'],'conversionCredit':attrs.get('Comment'),'nativeSampleRate':fs,'sharedLeadInRemovedSamples':cut,'globalMagnitudeScale':scale,'referenceBandHz':[200,1000],'directionSelection':'nearest measured direction; no subject/direction averaging','coordinateConvention':'SOFA azimuth positive left, elevation up; receiver 0 left / receiver 1 right','elevationRangeDegrees':[float(positions[:,1].min()),float(positions[:,1].max())],'processing':'shared lead-in removal, one common scalar, polyphase Kaiser resampling with FIR transfer gain correction; ITDs preserved','resampler':'scipy.signal.resample_poly, Kaiser beta 8.6','referenceTarget':'diffuse-field referenced, minimum-phase common equalizer','commonEqualizer':{'method':'solid-angle-weighted two-ear power mean; 1/6-octave smoothing; common minimum-phase inverse','lengthNativeSamples':len(eq),'sharedResamplingGuardNativeSamples':32,'maximumBoostDb':36,'maximumCutDb':24,'preparationOnly':True,'relativeEarAndDirectionTransferPreserved':True,'maxTargetErrorDb25to18k':eq_error,'reference':'https://sound.media.mit.edu/resources/KEMAR/KEMAR-FAQ.txt Q14'},'lfCaution':'Below 100 Hz these historical measurements have limited SNR; equalization removes shared measurement roll-off but does not create new measured LF data' }
 for target in [44100,48000,96000]:
  gcd=math.gcd(fs,target);data=ir if target==fs else resample_poly(ir,target//gcd,fs//gcd,axis=-1,window=('kaiser',8.6))*fs/target
  eq_data=eq if target==fs else resample_poly(eq,target//gcd,fs//gcd,window=('kaiser',8.6))*fs/target
  header=np.array([0x32465248,target,len(positions),data.shape[2],len(eq_data)],dtype='<u4').tobytes();(out/f'hrtf-{target}.bin').write_bytes(header+positions.astype('<f4').tobytes()+data.astype('<f4').tobytes()+eq_data.astype('<f4').tobytes())
  print(target,data.shape)
 (out/'hrtf-provenance.json').write_text(json.dumps(meta,indent=2)+'\n');(out/'HRTF-LICENSE.txt').write_text(attrs['License']+'\n\n'+attrs['References']+'\n\n'+attrs.get('Comment','')+'\nSource: '+args.source+'\n')
