import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// Browser auto-translate (Google Translate etc.) wraps text nodes in <font>
// elements, so React later tries to remove/insert nodes that are no longer
// where it expects them and throws "removeChild"/"insertBefore" errors.
// Make those two DOM calls tolerant of translation-mutated trees.
/* eslint-disable @typescript-eslint/no-explicit-any */
if (typeof Node === 'function' && Node.prototype) {
  const proto: any = Node.prototype
  const origRemoveChild = proto.removeChild
  proto.removeChild = function (child: any) {
    if (child && child.parentNode !== this) {
      if (child.parentNode) return origRemoveChild.call(child.parentNode, child)
      return child
    }
    return origRemoveChild.call(this, child)
  }
  const origInsertBefore = proto.insertBefore
  proto.insertBefore = function (newNode: any, refNode: any) {
    if (refNode && refNode.parentNode !== this) {
      return origInsertBefore.call(this, newNode, null)
    }
    return origInsertBefore.call(this, newNode, refNode)
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
