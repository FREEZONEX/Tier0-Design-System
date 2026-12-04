import React from 'react'
import { createRoot } from 'react-dom/client'
import { Copy } from 'lucide-react'
import { Button } from '@tier0/ui/components/ui/button'
import { Textarea } from '@tier0/ui/components/ui/textarea'

function SkillEditor({ brief, example, prompt }) {
  return <>
    <label htmlFor="sk-brief">你的需求</label>
    <Textarea id="sk-brief" defaultValue={brief} placeholder={example} rows={3} />
    <div className="sk-editor-actions">
      <details><summary>预览指令</summary><pre>{prompt}</pre></details>
      <Button className="ui-btn default" data-copy={prompt} icon={<Copy size={16} />}>复制指令</Button>
    </div>
  </>
}

let host, root
function mountEditor() {
  const next = document.querySelector('[data-skill-editor]')
  if (next === host) return
  root?.unmount()
  host = next
  root = host ? createRoot(host) : null
  if (root) root.render(<SkillEditor {...host.dataset} />)
}

document.addEventListener('portal:render', mountEditor)
mountEditor()
