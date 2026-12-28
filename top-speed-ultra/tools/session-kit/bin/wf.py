import json,sys,os
D='/root/.claude/projects/-home-user-Claude/ea3436eb-0757-5795-ae9c-6c7f8497df20/subagents/workflows/'
names={'wf_c8f4de2a-1da':'pack last check','wf_6c790c06-3c9':'code review','wf_4e875c3b-289':'late clips','wf_d2bff00e-75b':'front judges'}
for r in (sys.argv[1:] or names):
    lab={};done=[]
    try: L=open(D+r+'/journal.jsonl').read().splitlines()
    except Exception as e: print(r,e); continue
    for l in L:
        try: d=json.loads(l)
        except: continue
        a=(d.get('agentId') or '')
        if d.get('type')=='started': lab[a]=d.get('label')
        if d.get('type')=='result': done.append(lab.pop(a,None))
    print(names.get(r,r),'| done:',done,'| working:',list(lab.values()))
