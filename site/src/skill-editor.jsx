import React from 'react'
import { createRoot } from 'react-dom/client'
import { Copy } from 'lucide-react'
import { Button } from '@tier0/ui/components/ui/button'
import { Textarea } from '@tier0/ui/components/ui/textarea'
import { Accordion } from './components/arc/accordion'

function SkillEditor({ brief, example, prompt, files }) {
  const items = [
    {
      title: '预览指令',
      meta: `${prompt.split('\n').length} 行`,
      content: (
        <div className="sk-code-panel">
          <pre><code>{prompt}</code></pre>
        </div>
      ),
    },
  ]

  if (files) {
    items.push({
      title: '查看技能文件',
      content: (
        <div className="sk-code-panel">
          <pre><code>{files}</code></pre>
        </div>
      ),
    })
  }

  return <>
    <label htmlFor="sk-brief">你的需求</label>
    <Textarea id="sk-brief" defaultValue={brief} placeholder={example} rows={3} />
    <div className="sk-editor-actions">
      <Button className="ui-btn default" data-copy={prompt} icon={<Copy size={16} />}>复制指令</Button>
    </div>
    <div className="sk-accordion-wrap">
      <Accordion items={items} defaultOpen={-1} />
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
