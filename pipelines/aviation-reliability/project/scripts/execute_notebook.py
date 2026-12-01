"""Execute plain Python notebook cells locally without a socket-based kernel.

Captures tables, Markdown and Matplotlib output. Native Kaggle execution remains
a separate platform gate. No claim of native Kaggle execution is made here.
"""
import base64,contextlib,io,json,os,time,traceback
from pathlib import Path
from unittest.mock import patch
import nbformat,matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from nbconvert import HTMLExporter
ROOT=Path(__file__).resolve().parents[1]
nb=nbformat.read(ROOT/'kaggle/aviation-reliability.ipynb',as_version=4)
namespace={'__name__':'__main__'};started=time.monotonic();count=0
os.chdir(ROOT)
for cell in nb.cells:
    if cell.cell_type!='code':continue
    count+=1;cell.execution_count=count;cell.outputs=[];stream=io.StringIO()
    def display(*objects,**kwargs):
        for obj in objects:
            data={'text/plain':str(obj)}
            if hasattr(obj,'_repr_html_'):data['text/html']=obj._repr_html_()
            if hasattr(obj,'_repr_markdown_'):data['text/markdown']=obj._repr_markdown_()
            cell.outputs.append(nbformat.v4.new_output('display_data',data={k:v for k,v in data.items() if v is not None}))
    def show(*args,**kwargs):
        for num in plt.get_fignums():
            f=plt.figure(num);buf=io.BytesIO();f.savefig(buf,format='png',dpi=120)
            cell.outputs.append(nbformat.v4.new_output('display_data',data={'image/png':base64.b64encode(buf.getvalue()).decode()}))
        plt.close('all')
    try:
        with contextlib.redirect_stdout(stream),contextlib.redirect_stderr(stream),patch('IPython.display.display',display),patch.object(plt,'show',show):
            exec(compile(cell.source,f'notebook-cell-{count}','exec'),namespace)
        if stream.getvalue():cell.outputs.append(nbformat.v4.new_output('stream',name='stdout',text=stream.getvalue()))
    except Exception:
        cell.outputs.append(nbformat.v4.new_output('error',ename='ExecutionError',evalue='Cell failed',traceback=traceback.format_exc().splitlines()))
        nbformat.write(nb,ROOT/'kaggle/aviation-reliability.executed.ipynb');raise
nbformat.write(nb,ROOT/'kaggle/aviation-reliability.executed.ipynb')
body,_=HTMLExporter(embed_images=True).from_notebook_node(nb)
(ROOT/'kaggle/aviation-reliability.html').write_text(body)
report={'passed':True,'execution':'local_python_cell_executor','native_kaggle_execution':False,
 'code_cells':count,'executed_cells':count,'errors':0,'seconds':round(time.monotonic()-started,3)}
(ROOT/'evidence/notebook-execution.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report,indent=2))
