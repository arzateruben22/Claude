"""1 of 3. Finds each client in the shop's own photo: python mask.py waves-taper high-fade ... writes work/<id>-mask.png.
Needs numpy, onnxruntime and Pillow, and the model from the npm package @imgly/background-removal-node, unpacked into
work/package (npm pack @imgly/background-removal-node@1.4.5). That package has its own licence (AGPL); it is a tool
here and nothing of it is on the site."""
import sys, json, os
import numpy as np, onnxruntime as ort
from PIL import Image
HERE=os.path.dirname(os.path.abspath(__file__)); WORK=os.path.join(HERE,'work',''); base=WORK+'package/dist/'
model=WORK+'medium.onnx'
if not os.path.exists(model):
    r=json.load(open(base+'resources.json'))['/models/medium']
    with open(model,'wb') as f:
        for c in r['chunks']: f.write(open(base+c['hash'],'rb').read())
o=ort.SessionOptions(); o.intra_op_num_threads=2
s=ort.InferenceSession(model,o,providers=['CPUExecutionProvider'])
inp=s.get_inputs()[0]; print(inp.name,inp.shape,inp.type)
photos=os.path.join(HERE,'..','photos','')
for n in sys.argv[1:]:
    im=Image.open(photos+n+'-960.webp').convert('RGB'); w,h=im.size
    a=np.asarray(im.resize((1024,1024),Image.BICUBIC)).astype('float32')
    a=((a-128)/256).transpose(2,0,1)[None]
    m=s.run(None,{inp.name:a})[0]; m=np.squeeze(m); print(n,m.shape,m.min(),m.max())
    m=(np.clip(m,0,1)*255).astype('uint8') if m.max()<=1.5 else m.astype('uint8')
    Image.fromarray(m).resize((w,h),Image.BICUBIC).save(WORK+n+'-mask.png')
