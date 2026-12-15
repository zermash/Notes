import type { PageFrame } from "./types"
import type { Element, Root } from "hast"
import { pathToRoot } from "../../util/path"
import { visit } from "unist-util-visit"

const subjects: Record<string, [string, string]> = {
  физика: ["Физика", "physics"],
  "мат-ан": ["Математический анализ", "analysis"],
  "ан-гем": ["Аналитическая геометрия", "geometry"],
}

const clean = (s: string) => s.replace(/^\d+_/, "").replaceAll("_", " ")
const label = (n: number) => {
  const end = n % 10,
    many = n % 100 >= 11 && n % 100 <= 14
  return n + " " + (many ? "тем" : end === 1 ? "тема" : end >= 2 && end <= 4 ? "темы" : "тем")
}
const lectures = "для-записи-лекций"
const exams = "для-подготовки-к-сессии"
const index = "00_содержание"
const isReview = (s: string) => /\/\d+_(формулы|ключевые-понятия)$/.test(s)
const styleFor = (dir: string) => subjects[dir]?.[1] ?? "subject-auto"
const element = (
  tagName: string,
  properties: Element["properties"],
  children: Element["children"],
): Element => ({ type: "element", tagName, properties, children })
const word = (value: string) => ({ type: "text" as const, value })

// Short, readable selectors for the numbered courses, stable as titles change.
export function notesPageClass(slug: string): string {
  if (slug === "index") return "page-home"
  const [branch, key, file] = slug.split("/")
  const subject = subjects[key]?.[1]
  if (subject && (branch === lectures || branch === exams) && slug.split("/").length === 3) {
    const base = "page-" + subject + (branch === exams ? "-exam" : "")
    if (file === index) return base
    if (file === "index") return base + "-folder"
    const number = file.match(/^(\d+)_/)?.[1]
    if (number) return base + "-" + number
  }
  return "page-" + slug.replaceAll("/", "--").replace(/[^\p{L}\p{N}_-]/gu, "-")
}

export const NotesFrame: PageFrame = {
  name: "notes",
  render({ componentData: data, left, right, pageBody: Content, afterBody }) {
    const slug = data.fileData.slug!
    const base = pathToRoot(slug) + "/"
    const [branch, key, file] = slug.split("/")
    const home = slug === "index"
    const exam = branch === exams
    const course = branch === lectures && file === index
    const folder = !home && slug.endsWith("/index")
    const pages = data.allFiles
      .filter((f) => f.slug && /^[^/]+\/[^/]+\/\d+_/.test(f.slug))
      .sort((a, b) => a.slug!.localeCompare(b.slug!, "ru", { numeric: true }))
    const subjectName = (dir: string) => {
      const heading = pages.find((f) => f.slug === lectures + "/" + dir + "/" + index)?.frontmatter
        ?.title
      return (
        subjects[dir]?.[0] ??
        (heading && heading !== "00_Содержание" ? String(heading) : dir.replaceAll("-", " "))
      )
    }
    const subject = key && key !== "index" && (branch === lectures || exam) ? subjectName(key) : ""
    const style = subject ? styleFor(key) : ""
    const inFolder = (dir: string) =>
      pages
        .filter((f) => f.slug!.startsWith(dir + "/") && !f.slug!.endsWith("/" + index))
        .sort((a, b) => Number(isReview(a.slug!)) - Number(isReview(b.slug!)))
    const items = inFolder(branch + "/" + key)
    const formula = inFolder(lectures + "/" + key).find((f) => isReview(f.slug!))
    const reviewName = formula?.slug?.endsWith("_ключевые-понятия") ? "Ключевые понятия" : "Формулы"
    const related = inFolder(exams + "/" + key)
    const position = items.findIndex((page) => page.slug === slug)
    const contents = lectures + "/" + key + "/" + index
    const hasCourse = pages.some((f) => f.slug === contents)
    const prev = items[position - 1],
      next = position >= 0 ? items[position + 1] : undefined
    const title = (p: typeof prev) =>
      clean(String(p.frontmatter?.title || p.slug!.split("/").pop()))
    const tree = data.tree as Root
    const first = tree.children.find((t) => t.type === "element" && t.tagName === "h1") as
      Element | undefined
    // Obsidian block IDs can replace generated heading IDs after Quartz builds its TOC.
    // Normalize copies used for rendering only, keeping source Markdown intact.
    const aliases = new Map<string, string>()
    visit(tree, "element", (node) => {
      const id = node.properties.id
      if (typeof id !== "string") return
      aliases.set("#%5E" + id, id)
      aliases.set("#^" + id, id)
      if (!/^h[1-6]$/.test(node.tagName)) return
      for (const child of node.children) {
        if (child.type !== "element" || child.properties.role !== "anchor") continue
        const href = child.properties.href
        if (typeof href === "string" && href !== "#" + id) aliases.set(href, id)
      }
    })
    visit(tree, "element", (node) => {
      if (node.tagName !== "a") return
      const id = aliases.get(String(node.properties.href))
      if (id) node.properties.href = "#" + id
    })
    const toc = data.fileData.toc?.map((entry) => ({
      ...entry,
      slug: aliases.get("#" + entry.slug) ?? entry.slug,
    }))
    const pageData = { ...data, fileData: { ...data.fileData, toc } }
    if (home) {
      // Keep manually ordered links first. Only opt-in pages may add cards to the catalog.
      const lists = tree.children.filter(
        (t): t is Element => t.type === "element" && t.tagName === "ul",
      )
      const present = new Set<string>()
      visit(tree, "element", (node) => {
        if (node.tagName === "a") present.add(String(node.properties.href).replace(/^\.\//, ""))
      })
      for (const page of pages) {
        const fm = page.frontmatter
        const url = page.slug!
        if (fm?.catalog !== true || fm.unlisted || fm.draft || fm.password || present.has(url))
          continue
        const [section, dir, name] = url.split("/")
        const isExam = section === exams
        if (
          !isExam &&
          (section !== lectures || name !== index || !inFolder(section + "/" + dir).length)
        )
          continue
        const list = lists[isExam ? 1 : 0]
        if (!list) continue
        const label = subjectName(dir)
        const content = [element("strong", {}, [word(isExam ? title(page) : label)])]
        if (isExam)
          content.unshift(element("span", { className: ["mark", styleFor(dir)] }, [word(label)]))
        const link = element(
          "a",
          { href: "./" + url, className: ["internal", "internal-link"], "data-slug": url },
          content,
        )
        list.children.push(element("li", {}, [link]))
        present.add(url)
      }
      visit(tree, "element", (node) => {
        if (node.tagName !== "a") return
        const url = String(node.properties.href)
        if (!url.endsWith("/" + index)) return
        const dir = url.replace(/^\.\//, "").split("/").slice(0, -1).join("/")
        const lessons = inFolder(dir)
        const count = lessons.length
        if (!count) return
        node.properties["data-lessons"] = JSON.stringify(lessons.map((f) => f.slug))
        node.properties["data-subject"] = styleFor(dir.split("/")[1])
        node.children.push({
          type: "element",
          tagName: "span",
          properties: { className: ["total"] },
          children: [{ type: "text", value: label(count) }],
        })
      })
    }
    if (course) {
      if (first && subject) first.children = [{ type: "text", value: subject }]
      const table = tree.children.find((t) => t.type === "element" && t.tagName === "table") as
        Element | undefined
      if (table) {
        table.properties.className = ["topics"]
        visit(table, "element", (node) => {
          if (node.tagName !== "a") return
          const text = node.children[0]
          if (text?.type === "text" && /^\d+_/.test(text.value)) {
            node.properties["data-number"] = text.value.split("_")[0]
            text.value = clean(text.value)
          }
        })
      }
    }
    const kind = home ? "catalog" : course ? "course" : folder ? "directory" : "lesson"
    return (
      <>
        <a href="#main" class="skip">
          К содержанию страницы
        </a>
        <header class="mast">
          <div class="wrap">
            <a class="brand" href={base}>
              <svg width="35" height="35" viewBox="0 0 36 36" aria-hidden="true">
                <rect x="4" y="2" width="29" height="32" rx="6" fill="#3657ed" />
                <path d="M12 2v32" stroke="#fff" stroke-opacity=".62" stroke-width="1.6" />
                <path
                  d="M17 11h10m-10 5h7"
                  stroke="white"
                  stroke-width="2.1"
                  stroke-linecap="round"
                />
                <path d="M21 25h6v10l-3-2-3 2z" fill="#ffca54" />
              </svg>
              Физ Фак
            </a>
            <nav aria-label="Разделы сайта">
              <a href={base + "#предметы"}>Предметы</a>
              <a href={base + "#к-экзаменам"}>К экзаменам</a>
              <a href={base + "#литература"}>Литература</a>
            </nav>
            <div class="actions">
              {left.map((C) => (
                <C {...data} />
              ))}
            </div>
          </div>
        </header>
        <main
          class={[
            "wrap",
            kind,
            style,
            exam && !folder ? "exam" : "",
            formula?.slug === slug ? "formulas" : "",
          ]
            .filter(Boolean)
            .join(" ")}
          id="main"
          data-reading={position >= 0 ? slug : undefined}
        >
          {!home && (
            <nav class="crumbs" aria-label="Путь к странице">
              <a href={base}>Главная</a>
              {exam && <a href={base + "#к-экзаменам"}>К экзаменам</a>}
              {subject &&
                (course || !hasCourse ? (
                  <span>{subject}</span>
                ) : (
                  <a href={base + contents}>{subject}</a>
                ))}
              {position >= 0 && (
                <span>
                  {exam
                    ? title(items[position])
                    : formula?.slug === slug
                      ? reviewName
                      : "Тема " + Number(file.split("_")[0])}
                </span>
              )}
            </nav>
          )}
          <div class="reading">
            <div class="center">
              {!first && !folder && !home && (
                <h1>{clean(String(data.fileData.frontmatter?.title ?? ""))}</h1>
              )}
              <Content {...data} />
              {afterBody.map((C) => (
                <C {...data} />
              ))}
              {position >= 0 && (
                <nav class="paging" aria-label="Соседние темы">
                  {prev && (
                    <a href={base + prev.slug}>
                      <small>← Назад</small>
                      {title(prev)}
                    </a>
                  )}
                  {next && (
                    <a class="forward" href={base + next.slug}>
                      <small>Далее →</small>
                      {title(next)}
                    </a>
                  )}
                  {!next && (
                    <a class="forward" href={base + (exam ? "#к-экзаменам" : contents)}>
                      <small>Вернуться ↑</small>
                      {exam ? "К экзаменам" : subject}
                    </a>
                  )}
                </nav>
              )}
            </div>
            {!home && !folder && (
              <aside class="guide">
                {subject && (
                  <nav aria-label="Материалы предмета" class="shortcuts">
                    {hasCourse && !course && <a href={base + contents}>Все темы</a>}
                    {formula && formula.slug !== slug && (
                      <a href={base + formula.slug}>
                        {reviewName === "Формулы" ? "Лист формул" : reviewName}
                      </a>
                    )}
                    {related.map((p) => p.slug !== slug && <a href={base + p.slug}>{title(p)}</a>)}
                  </nav>
                )}
                {!course && right.map((C) => <C {...pageData} />)}
                {!course && toc && toc.length > 1 && (
                  <details class="mobile-toc">
                    <summary>Оглавление</summary>
                    <nav aria-label="Разделы страницы">
                      {toc.map((t) => (
                        <a href={"#" + t.slug}>{t.text}</a>
                      ))}
                    </nav>
                  </details>
                )}
              </aside>
            )}
          </div>
        </main>
        {(home || course || position >= 0) && (
          <script defer src={base + "static/study-progress.js?v=map2"}></script>
        )}
        <div class="wrap closing">
          <a href={base}>Физ Фак</a>
          <a href="#quartz-root">Наверх ↑</a>
        </div>
      </>
    )
  },
}
