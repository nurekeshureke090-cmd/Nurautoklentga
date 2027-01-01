import subprocess as sp,os,time,concurrent.futures as C
cuts=[0,68,118,178,220,276,321,360,400,432,474,516,561,604,641,675,720]
def segment(pair):
 a,b=pair
 while not os.path.exists('post/%04d.png'%(b-1)):time.sleep(1)
 time.sleep(.55)
 sp.run(['bash','encode.sh',str(a),str(b-a)],check=True)
 print(a,b,flush=True)
with C.ThreadPoolExecutor(2) as pool:list(pool.map(segment,zip(cuts,cuts[1:])))
