import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  ArrowUpRight,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Globe2,
  Leaf,
  Lightbulb,
  LoaderCircle,
  Search,
  ShieldCheck,
  Telescope,
  X,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import logo from "@/assets/dogrubilgi-logo.png.asset.json";
import { z } from "zod";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { questionSchema, readableAnswer, researchEventSchema, type Source } from "@/lib/research";

export const Route = createFileRoute("/")({
  validateSearch: z.object({ q: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "DoğruBilgi — Merak et. Sor. Öğren." },
      {
        name: "description",
        content:
          "Merak ettiğiniz konuları keşfedin. Açık, anlaşılır ve kaynaklara dayanan yanıtlar alın.",
      },
      { property: "og:title", content: "DoğruBilgi — Merak et. Sor. Öğren." },
      {
        property: "og:description",
        content: "Sorularınıza kaynaklara dayanan, anlaşılır yanıtlar.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const topics = [
  {
    name: "Bilim",
    icon: Telescope,
    question: "Gökyüzü neden mavi görünür?",
    description: "Her gün gördüğümüz bir şeyin ardındaki bilim.",
    tone: "science",
  },
  {
    name: "Teknoloji",
    icon: Lightbulb,
    question: "Yapay zekâ nasıl öğrenir?",
    description: "Geleceği şekillendiren teknolojiyi anlayın.",
    tone: "technology",
  },
  {
    name: "Doğa",
    icon: Leaf,
    question: "Ağaçlar birbirleriyle iletişim kurar mı?",
    description: "Doğanın görünmeyen bağlantılarını keşfedin.",
    tone: "nature",
  },
];

function Index() {
  const { q } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [question, setQuestion] = useState(q ?? "");
  const [asked, setAsked] = useState("");
  const [answer, setAnswer] = useState("");
  const [sources, setSources] = useState<Source[]>([]);
  const [searchSuggestions, setSearchSuggestions] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [panel, setPanel] = useState<"about" | "privacy" | null>(null);
  const [showTopics, setShowTopics] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => {
    setReady(true);
  }, []);

  async function ask(value: string) {
    if (busy) return;
    const parsed = questionSchema.safeParse({ question: value });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Lütfen bir soru yazın.");
      inputRef.current?.focus();
      return;
    }
    setQuestion(parsed.data.question);
    setAsked(parsed.data.question);
    setAnswer("");
    setSources([]);
    setSearchSuggestions("");
    setError("");
    setBusy(true);
    void navigate({ search: { q: parsed.data.question }, replace: true });
    const controller = new AbortController();
    abortRef.current = controller;
    let done = false;
    try {
      const response = await fetch("/api/answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
        signal: controller.signal,
      });
      if (!response.ok || !response.body)
        throw new Error("Yanıt servisine ulaşılamadı. Lütfen daha sonra tekrar deneyin.");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (true) {
        const chunk = await reader.read();
        buffer += decoder.decode(chunk.value, { stream: !chunk.done });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const event = researchEventSchema.parse(JSON.parse(line));
          if (event.type === "delta") setAnswer((prev) => prev + event.text);
          if (event.type === "source")
            setSources((prev) =>
              prev.some((source) => source.url === event.source.url)
                ? prev
                : [...prev, event.source],
            );
          if (event.type === "searchSuggestions") setSearchSuggestions(event.html);
          if (event.type === "done") done = true;
          if (event.type === "error") throw new Error(event.message);
        }
        if (chunk.done) break;
      }
      if (!done) throw new Error("Yanıt tamamlanamadı. Lütfen daha sonra tekrar deneyin.");
    } catch (failure) {
      if (controller.signal.aborted)
        setError("Araştırma durduruldu. Varsa aşağıdaki yanıt henüz tamamlanmadı.");
      else
        setError(
          failure instanceof Error ? failure.message : "Bir sorun oluştu. Lütfen tekrar deneyin.",
        );
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }

  function choose(value: string) {
    setQuestion(value);
    inputRef.current?.focus();
    inputRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  return (
    <div className="site-shell">
      <header className="site-header">
        <Link to="/" search={{}} className="brand" aria-label="DoğruBilgi ana sayfa">
          <img
            src={logo.url}
            alt="DoğruBilgi — Bilgiye inanma, önce sorgula!"
            className="brand-logo"
          />
        </Link>
        <nav aria-label="Ana menü">
          <a href="#nasil-calisir" className="nav-link">
            Nasıl çalışır?
          </a>
          <button className="nav-link" onClick={() => setPanel("about")}>
            Hakkımızda
          </button>
          <span className="nav-divider" />
          <span className="language">
            <Globe2 size={15} /> Türkçe
          </span>
        </nav>
      </header>

      <main>
        <section className="hero-section" aria-labelledby="main-title">
          <div className="eyebrow">
            <span className="status-dot" /> MERAKINIZ, DOĞRU YERDE.
          </div>
          <h1 id="main-title">
            Her soru, yeni bir
            <br />
            <span className="hero-emphasis">keşfin başlangıcı.</span>
          </h1>
          <p className="hero-description">
            Aklınıza takılanı sorun. Karmaşık bilgileri değil,
            <br className="desktop-break" /> kaynaklara dayanan, açık ve anlaşılır yanıtları
            keşfedin.
          </p>

          <form
            className="question-box"
            onSubmit={(event) => {
              event.preventDefault();
              void ask(question);
            }}
          >
            <label className="sr-only" htmlFor="question">
              Ne merak ediyorsunuz?
            </label>
            <div className="question-input-row">
              <Search size={22} />
              <textarea
                id="question"
                ref={inputRef}
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="Ne merak ediyorsunuz?"
                maxLength={1500}
                disabled={busy}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void ask(question);
                  }
                }}
              />
            </div>
            <div className="question-bottom">
              <span className="composer-hint">
                <Globe2 size={14} /> Bilginin peşinden, kaynaklarına kadar.
              </span>
              {busy ? (
                <button
                  type="button"
                  className="ask-button"
                  onClick={() => abortRef.current?.abort()}
                >
                  <X size={16} /> Durdur
                </button>
              ) : (
                <button type="submit" className="ask-button" disabled={!ready}>
                  Yanıtı keşfet <ArrowUp size={17} />
                </button>
              )}
            </div>
          </form>
          <div className="trust-row">
            <span>
              <ShieldCheck size={15} /> Kaynaklara dayalı
            </span>
            <span className="trust-separator" />
            <span>
              <BookOpen size={15} /> Anlaşılır yanıtlar
            </span>
            <span className="trust-separator" />
            <span>
              <Check size={15} /> Ücretsiz keşfet
            </span>
          </div>
          {error && (
            <p className="error-message" role="alert">
              {error}
            </p>
          )}
        </section>

        {asked && (
          <section className="answer-section" aria-label="Araştırma yanıtı">
            <div className="answer-heading">
              <span className="section-kicker">
                <BookOpen size={16} /> MERAKINIZIN YANITI
              </span>
              {busy && (
                <span className="research-status" role="status">
                  <LoaderCircle size={15} className="animate-spin" /> Kaynaklar araştırılıyor…
                </span>
              )}
            </div>
            <h2>{asked}</h2>
            {answer ? (
              <div className="answer-prose">
                <ReactMarkdown
                  components={{
                    a: ({ children, href }) => (
                      <a href={href} target="_blank" rel="noopener noreferrer">
                        {children}
                      </a>
                    ),
                  }}
                >
                  {readableAnswer(answer)}
                </ReactMarkdown>
              </div>
            ) : busy ? (
              <div className="answer-skeleton">
                <span />
                <span />
                <span />
              </div>
            ) : null}
            {sources.length > 0 && (
              <div className="sources">
                <h3>
                  <Globe2 size={16} /> Kaynaklar <span>{sources.length}</span>
                </h3>
                <div className="source-grid">
                  {sources.map((source, i) => (
                    <a
                      key={source.url}
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="source-card"
                    >
                      <span className="source-number">{i + 1}</span>
                      <div>
                        <strong>{source.title}</strong>
                        <span>{new URL(source.url).hostname.replace(/^www\./, "")}</span>
                      </div>
                      <ArrowUpRight size={16} />
                    </a>
                  ))}
                </div>
              </div>
            )}
            {searchSuggestions && (
              <iframe
                title="Google arama önerileri"
                sandbox="allow-popups allow-popups-to-escape-sandbox"
                srcDoc={searchSuggestions}
                className="search-suggestions"
              />
            )}
            {!busy && answer && (
              <p className="answer-disclaimer">
                <ShieldCheck size={14} />{" "}
                {sources.length
                  ? "Kaynakları inceleyerek bilgileri kontrol edin. Yapay zekâ yanıtları hata içerebilir."
                  : "Bu yanıtta kaynak bağlantısı sağlanamadı. Bilgileri bağımsız olarak kontrol edin."}
              </p>
            )}
          </section>
        )}

        <section className="explore-section" id="kesfet" aria-labelledby="explore-title">
          <div className="section-heading">
            <div>
              <span className="section-kicker">KÜÇÜK BİR MERAKLA BAŞLAYIN</span>
              <h2 id="explore-title">Bugün ne keşfetmek istersiniz?</h2>
            </div>
            <button className="more-topics" onClick={() => setShowTopics((prev) => !prev)}>
              Konuları keşfet <ChevronDown size={16} className={showTopics ? "rotate-180" : ""} />
            </button>
          </div>
          {showTopics && (
            <div className="topic-chips">
              {["Tarih", "Sağlık", "Uzay", "Günlük yaşam"].map((topic) => (
                <button
                  key={topic}
                  onClick={() =>
                    choose(
                      topic === "Tarih"
                        ? "İlk yazı sistemleri nasıl ortaya çıktı?"
                        : topic === "Sağlık"
                          ? "Uyku neden önemlidir?"
                          : topic === "Uzay"
                            ? "Kara delikler nasıl oluşur?"
                            : "Gökkuşağı nasıl oluşur?",
                    )
                  }
                >
                  {topic}
                  <ArrowUpRight size={14} />
                </button>
              ))}
            </div>
          )}
          <div className="topic-grid">
            {topics.map((topic) => (
              <button
                className={`topic-card ${topic.tone}`}
                key={topic.name}
                onClick={() => choose(topic.question)}
              >
                <span className="topic-category">
                  <span className="topic-icon">
                    <topic.icon size={19} />
                  </span>
                  {topic.name}
                </span>
                <h3>{topic.question}</h3>
                <p>{topic.description}</p>
                <span className="topic-arrow">
                  <ArrowUpRight size={21} />
                </span>
              </button>
            ))}
          </div>
          <div className="suggestion-line">
            <span>Biraz daha ilham:</span>
            {[
              "Kahve uykumuzu neden kaçırır?",
              "İnternet nasıl çalışır?",
              "Zaman neden görecelidir?",
            ].map((text) => (
              <button key={text} onClick={() => choose(text)}>
                {text}
                <ArrowUpRight size={12} />
              </button>
            ))}
          </div>
        </section>

        <section className="how-section" id="nasil-calisir" aria-labelledby="how-title">
          <div className="how-intro">
            <span className="section-kicker">BİLGİYE GİDEN KISA YOL</span>
            <h2 id="how-title">
              Meraktan
              <br />
              anlamaya.
            </h2>
            <p>Üç adımda, daha fazlasını öğrenin.</p>
          </div>
          <div className="steps">
            {[
              {
                title: "Sorunuzu sorun",
                text: "Büyük ya da küçük, aklınızdaki her soruyla başlayın.",
                icon: Search,
              },
              {
                title: "Kaynakları keşfedin",
                text: "Sorunuz için ilgili web kaynakları araştırılsın.",
                icon: Globe2,
              },
              {
                title: "Anlayarak öğrenin",
                text: "Anlaşılır bir yanıt alın, kaynaklarını kendiniz inceleyin.",
                icon: BookOpen,
              },
            ].map((step, index) => (
              <div className="step" key={step.title}>
                <span className="step-number">0{index + 1}</span>
                <step.icon size={23} strokeWidth={1.5} />
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </div>
            ))}
          </div>
        </section>

        <div className="closing-note">
          <span className="note-symbol">“</span>
          <p>Bilmek, doğru soruyu sormakla başlar.</p>
          <span className="small-rule" />
        </div>
      </main>

      <footer className="site-footer">
        <div className="footer-top">
          <Link to="/" search={{}} className="brand footer-brand">
            <img src={logo.url} alt="DoğruBilgi" className="brand-logo footer-logo" />
          </Link>
          <span>Merak et. Sor. Öğren.</span>
          <button onClick={() => inputRef.current?.focus()} className="back-to-question">
            Bir soru sor <ArrowRight size={15} />
          </button>
        </div>
        <div className="footer-bottom">
          <span>© {new Date().getFullYear()} DoğruBilgi</span>
          <p>Yapay zekâ destekli yanıtlar hata içerebilir. Kaynakları her zaman kontrol edin.</p>
          <button onClick={() => setPanel("privacy")}>Gizlilik</button>
        </div>
      </footer>

      <Dialog
        open={panel !== null}
        onOpenChange={(open) => {
          if (!open) setPanel(null);
        }}
      >
        <DialogContent className="info-dialog">
          <DialogTitle>
            {panel === "about" ? "Merakınız için DoğruBilgi." : "Gizliliğiniz hakkında"}
          </DialogTitle>
          <DialogDescription>
            {panel === "about"
              ? "DoğruBilgi, genel konulardaki sorularınıza web araştırmasıyla desteklenen, anlaşılır Türkçe yanıtlar sunar."
              : "Sorunuz, yanıt hazırlanması için yapay zekâ hizmetine ve web aramasına gönderilir. Sorularınıza kişisel veya hassas bilgi eklemeyin."}
          </DialogDescription>
          <p>
            {panel === "about"
              ? "Bilimden tarihe, teknolojiden günlük yaşama: öğrenmeye bir soruyla başlayın. Yanıtlardaki kaynakları inceleyin; yapay zekânın hata yapabileceğini unutmayın. Bu site profesyonel sağlık, hukuk veya finans danışmanlığının yerine geçmez."
              : "Bu sürümde soru geçmişiniz kaydedilmez. Sorunuz sayfanın adresinde görünebilir; bir bağlantıyı paylaşırken veya ortak cihaz kullanırken bunu dikkate alın."}
          </p>
        </DialogContent>
      </Dialog>
    </div>
  );
}
