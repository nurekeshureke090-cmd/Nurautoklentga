import subprocess as sp,os,time,concurrent.futures as C
cuts=[0, 23, 45, 79, 119, 147, 184, 214, 240, 267, 288, 316, 344, 374, 403, 428, 450, 480]
def segment(pair):
 a,b=pair
 while not os.path.exists('post/%04d.png'%(b-1)):time.sleep(1)
 time.sleep(1)
 sp.run(['bash','cut6.sh',str(a),str(b-a)],check=True)
 print(a,b,flush=True)
with C.ThreadPoolExecutor(2) as pool:list(pool.map(segment,zip(cuts,cuts[1:])))
