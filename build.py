import re
sh=open('shell.html').read()
for tag,f in [('/*CORE*/','core.js'),('/*LEVELS*/','levels.js'),('/*DEMOS*/','demos.js'),('/*UI*/','ui.js')]:
    src=open(f).read().replace("if (typeof module !== 'undefined') module.exports = SL;","").replace("if (typeof module !== 'undefined') module.exports = SL_LEVELS;","")
    assert tag in sh; sh=sh.replace(tag,'\n'+src)
open('index.html','w').write(sh); print('built',len(sh),'bytes')
