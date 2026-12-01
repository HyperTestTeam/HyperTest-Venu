import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { getPageMetadata, renderSeoHead, SEO_SHELLS, SITE_URL, PUBLIC_SITEMAP_PATHS } from './src/seo/metadata.js'

const seoStart = '<!-- ZAYLOPE_SEO_START -->'
const seoEnd = '<!-- ZAYLOPE_SEO_END -->'
let outputDirectory = resolve(process.cwd(), 'dist')

function renderHtmlForPath(template, pathname) {
  const start = template.indexOf(seoStart)
  const end = template.indexOf(seoEnd)
  if (start === -1 || end === -1 || end < start) {
    throw new Error('SEO head markers are missing from index.html')
  }
  return `${template.slice(0, start)}${seoStart}\n    ${renderSeoHead(getPageMetadata(pathname))}\n    ${seoEnd}${template.slice(end + seoEnd.length)}`
}

function seoOutputPlugin() {
  return {
    name: 'zaylope-seo-output',
    configResolved(config) {
      outputDirectory = resolve(config.root, config.build.outDir)
    },
    transformIndexHtml(html) {
      return renderHtmlForPath(html, '/')
    },
    apply: 'build',
    async closeBundle() {
      const indexPath = resolve(outputDirectory, 'index.html')
      const indexHtml = await readFile(indexPath, 'utf8')
      for (const route of SEO_SHELLS) {
        const path = route.fileName === 'not-found.html' ? '/__not_found__' : route.path
        await writeFile(
          resolve(outputDirectory, route.fileName),
          renderHtmlForPath(indexHtml, path),
          'utf8',
        )
      }

      const robotsPath = resolve(outputDirectory, 'robots.txt')
      const robotsContent = (await readFile(robotsPath, 'utf8')).trim()
      await writeFile(robotsPath, `${robotsContent}\nSitemap: ${SITE_URL}/sitemap.xml\n`, 'utf8')

      const sitemapEntries = PUBLIC_SITEMAP_PATHS
        .map(path => `  <url><loc>${SITE_URL}${path}</loc></url>`)
        .join('\n')
      await writeFile(
        resolve(outputDirectory, 'sitemap.xml'),
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapEntries}\n</urlset>\n`,
        'utf8',
      )
    },
  }
}

export default defineConfig({
  plugins: [react(), seoOutputPlugin()],
})
