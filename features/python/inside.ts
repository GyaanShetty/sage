/** Everything Python is made of comes from here, at this version and no other. */
export const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/";
/** A name that may be fetched for it: one file, straight out of that folder. */
export const mayFetch = (u: string): boolean => u.startsWith(PYODIDE) && /^[\w.+-]+$/.test(u.slice(PYODIDE.length)) && !u.slice(PYODIDE.length).startsWith("..");

/** What every program can use besides Python: `show` for a table, and a dark look for charts. */
const SETUP = `
import sys, os, json, base64, io, warnings
os.environ["MPLBACKEND"] = "AGG"
warnings.filterwarnings("ignore", category=DeprecationWarning)
_out = []
def _cell(v):
    try:
        if v is None or type(v).__name__ in ("NAType", "NaTType") or v != v: return None
    except Exception: pass
    if hasattr(v, "item"):
        try: v = v.item()
        except Exception: pass
    if isinstance(v, bool) or isinstance(v, (int, str)): return v if not isinstance(v, int) or abs(v) < 2**53 else str(v)
    if isinstance(v, float): return v if abs(v) != float("inf") else str(v)
    if hasattr(v, "isoformat"):
        s = v.isoformat(); return s[:10] if s.endswith("T00:00:00") else s.replace("T", " ")[:19]
    return str(v)[:300]
def show(x, title=""):
    """Put a table in the answer."""
    if hasattr(x, "to_frame") and not hasattr(x, "columns"): x = x.to_frame()
    if hasattr(x, "columns"):
        named = any(n is not None for n in x.index.names) or str(x.index.dtype) in ("object", "str", "string", "category")
        t = x.reset_index() if named else x
        cols = [" ".join(str(p) for p in c if str(p)) if isinstance(c, tuple) else str(c) for c in t.columns]
        rows = [[_cell(v) for v in r] for r in t.head(200).itertuples(index=False, name=None)]
        _out.append({"table": {"title": str(title)[:120], "cols": cols[:24], "rows": [r[:24] for r in rows], "of": len(t)}})
    else: print(x)
def _style():
    if "matplotlib" not in sys.modules: return
    import matplotlib as m
    from cycler import cycler
    ink, mute, line = "#f2f2f2", "#a0a0a0", "#333333"
    m.rcParams.update({"figure.facecolor": "#141414", "axes.facecolor": "#141414", "savefig.facecolor": "#141414", "text.color": ink, "axes.labelcolor": mute, "xtick.color": mute, "ytick.color": mute, "axes.edgecolor": line, "grid.color": "#262626", "axes.grid": True, "axes.axisbelow": True, "axes.spines.top": False, "axes.spines.right": False, "axes.prop_cycle": cycler(color=[ink, "#8c8c8c", "#c4c4c4", "#5f5f5f", "#dcdcdc", "#747474"]), "axes.titlelocation": "left", "axes.titlesize": 12, "axes.titlepad": 12, "font.size": 10, "legend.frameon": False, "figure.figsize": (8, 4.2), "figure.autolayout": True, "image.cmap": "gray"})
def _charts():
    if "matplotlib.pyplot" not in sys.modules: return
    import matplotlib.pyplot as plt
    for n in plt.get_fignums()[:8]:
        b = io.BytesIO(); plt.figure(n).savefig(b, format="png", dpi=180); _out.append({"png": base64.b64encode(b.getvalue()).decode()})
    plt.close("all")
def _take():
    s = json.dumps(_out); _out.clear(); return s
`;

/**
 * Runs in a worker, in a frame that has no address, no cookies and no way to
 * reach the network. The little Python needs to start is asked for from the
 * page, which hands over only files of Python's own.
 */
const WORKER = `
const B=${JSON.stringify(PYODIDE)},wait=new Map();let n=0,py=null,outs="",errs="",cut=false;
const MOST=60000;
self.fetch=(u)=>new Promise((ok,no)=>{const id=++n;wait.set(id,[ok,no]);postMessage({t:"get",id,u:String((u&&u.url)||u)})});
const say=(s)=>postMessage({t:"at",s});
const put=(k)=>(s)=>{if(outs.length+errs.length>MOST){cut=true;return}if(k)errs+=s+"\\n";else outs+=s+"\\n"};
async function start(){say("start");const{loadPyodide}=await import(B+"pyodide.mjs");py=await loadPyodide({indexURL:B,stdout:put(0),stderr:put(1)});py.runPython(${JSON.stringify(SETUP)});}
const last=(m)=>{const i=m.lastIndexOf('File "main.py"');if(i<0)return m.trim();const a=m.indexOf('  File "main.py"');return("Traceback (most recent call last):\\n"+m.slice(a)).trim()};
async function run(m){
  outs="";errs="";cut=false;let code=0;
  if(!py)await start();
  for(const f of m.files||[])py.FS.writeFile(f.name,new Uint8Array(f.bytes));
  const more=(m.files||[]).some(f=>/\\.xlsx?$/i.test(f.name))?["python-calamine"]:[];
  const src=(m.before||"")+"\\n"+m.code+"\\n"+(m.files&&m.files.length||/read_csv|read_excel/.test(m.code)?"import pandas":"")+(/\\.plot\\b|plt\\./.test(m.code)?"\\nimport matplotlib":"");
  say("packages");await py.loadPackagesFromImports(src,{messageCallback(){},errorCallback(){}});if(more.length)await py.loadPackage(more,{messageCallback(){},errorCallback(){}});
  if(/matplotlib|seaborn|\\.plot\\b|plt\\./.test(m.code))py.runPython("import matplotlib.pyplot\\n_style()");
  const lines=String(m.stdin||"").split("\\n");if(lines.length&&lines[lines.length-1]==="")lines.pop();let at=0;
  py.setStdin({stdin:()=>at<lines.length?lines[at++]:null});
  const ns=py.runPython("{'__name__':'__main__','show':show}");
  say("run");
  if(m.before)try{py.runPython(m.before,{globals:ns,filename:"loading.py"})}catch(e){const s=String(e&&e.message||e);ns.destroy();return postMessage({t:"done",id:m.id,stdout:"",stderr:s.trim(),code:1,rich:[]})}
  try{await py.runPythonAsync(m.code,{globals:ns,filename:"main.py"})}
  catch(e){const s=String(e&&e.message||e),x=/^SystemExit:? ?(.*)$/m.exec(s);if(e&&e.type==="SystemExit"){const c=x&&x[1]||"";code=!c||c==="None"?0:/^\\d+$/.test(c)?+c:1;if(code&&!/^\\d+$/.test(c))errs+=c}else{code=1;errs+=last(s)}}
  let rich=[];try{py.runPython("import sys; sys.stdout.flush(); sys.stderr.flush(); _charts()");rich=JSON.parse(py.runPython("_take()"))}catch(e){if(!code){code=1;errs+=last(String(e&&e.message||e))}}
  ns.destroy();
  postMessage({t:"done",id:m.id,stdout:outs+(cut?"\\n(the rest was too long to show)":""),stderr:errs.trim(),code,rich});
}
onmessage=(e)=>{const m=e.data;if(m.t==="got"){const w=wait.get(m.id);wait.delete(m.id);if(!w)return;if(m.bytes)w[0](new Response(m.bytes,{status:200,headers:{"content-type":m.type}}));else w[1](new TypeError("not reachable"));return}
if(m.t==="run")run(m).catch(x=>postMessage({t:"broke",id:m.id,why:String(x&&x.message||x),ready:!!py}))};
`;

/** The frame. Its own policy is tighter than the page's: no connections at all. */
export const FRAME = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: https://cdn.jsdelivr.net/pyodide/; worker-src blob:; connect-src 'none'"><script>
const w=new Worker(URL.createObjectURL(new Blob([${JSON.stringify(WORKER).replace(/</g, "\\u003c")}],{type:"text/javascript"})));
w.onmessage=e=>parent.postMessage(e.data,"*");w.onerror=e=>parent.postMessage({t:"dead",why:e.message||"The worker would not start"},"*");
onmessage=e=>{if(e.source===parent)w.postMessage(e.data)};parent.postMessage({t:"up"},"*");
</script>`;
