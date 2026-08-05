'use client'

import { useState } from 'react'
import { Download, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface Props {
  slipId: string
  fileName: string
}

export function DownloadImageButton({ slipId, fileName }: Props) {
  const [loading, setLoading] = useState(false)

  async function handleDownload() {
    const el = document.getElementById(slipId)
    if (!el) return
    setLoading(true)
    try {
      const { toPng } = await import('html-to-image')
      const dataUrl = await toPng(el, {
        pixelRatio: 2,
        backgroundColor: '#ffffff',
        skipFonts: false,
      })
      const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent)
      if (isIOS) {
        // iOS Safari không support download attribute — mở tab mới để user long-press save
        window.open(dataUrl, '_blank')
      } else {
        const link = document.createElement('a')
        link.download = `${fileName}.png`
        link.href = dataUrl
        link.click()
      }
    } catch (e) {
      console.error('Download failed:', e)
    }
    setLoading(false)
  }

  return (
    <Button
      onClick={handleDownload}
      disabled={loading}
      size="sm"
      variant="outline"
      className="gap-1.5 print:hidden"
    >
      {loading
        ? <Loader2 className="h-4 w-4 animate-spin" />
        : <Download className="h-4 w-4" />}
      {loading ? 'Đang tạo ảnh...' : 'Tải ảnh'}
    </Button>
  )
}
