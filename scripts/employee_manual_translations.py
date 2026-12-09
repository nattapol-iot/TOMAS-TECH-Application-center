"""Reviewed English/Japanese employee instructions, paired for coverage parity.

Each string is English || Japanese. Product menu names stay recognizable.
No translation services or runtime network requests are used.
"""
from html import escape

LOCALES = {'en': {}, 'ja': {}}


class Pair:
    def __init__(self, en='', ja=''):
        self.en, self.ja = en, ja

    def __add__(self, other):
        return Pair(self.en + other.en, self.ja + other.ja)


def pair(text):
    parts = text.split('||')
    if len(parts) != 2:
        raise ValueError('Expected English || Japanese: ' + text[:80])
    return Pair(*[s.strip() for s in parts])


def H(text):
    return pair(text)


def N(text):
    p = pair(text)
    return Pair('<aside class="note"><strong>Good to know</strong><p>' + p.en + '</p></aside>', '<aside class="note"><strong>補足</strong><p>' + p.ja + '</p></aside>')


def P(title, steps, result, extra=''):
    t, r = pair(title), pair(result)
    s = [pair(x) for x in steps]
    out = Pair()
    for lang, label in [('en', 'Check the result'), ('ja', '完了の確認')]:
        body = '<details class="procedure" open><summary>' + getattr(t, lang) + '</summary><div class="procedure-body"><ol>' + ''.join('<li>' + getattr(x, lang) + '</li>' for x in s) + '</ol><p class="result"><strong>' + label + '</strong> ' + getattr(r, lang) + '</p>'
        if extra:
            body += getattr(N(extra), lang)
        setattr(out, lang, body + '</div></details>')
    return out


def T(headers, rows):
    hh, rr = [pair(x) for x in headers], [[pair(x) for x in row] for row in rows]
    out = Pair()
    for lang in LOCALES:
        setattr(out, lang, '<div class="table-scroll"><table><thead><tr>' + ''.join('<th scope="col">' + getattr(x, lang) + '</th>' for x in hh) + '</tr></thead><tbody>' + ''.join('<tr>' + ''.join('<td>' + getattr(x, lang) + '</td>' for x in row) + '</tr>' for row in rr) + '</tbody></table></div>')
    return out


def C(id, title, menu, audience, body):
    fields = {k: pair(v) for k, v in [('title', title), ('menu', menu), ('audience', audience)]}
    for lang in LOCALES:
        LOCALES[lang][id] = dict(id=id, **{k: getattr(v, lang) for k, v in fields.items()}, body=getattr(body, lang))


C('start', 'Getting started and permissions || 利用開始とアクセス権限', 'Sign-in → My Profile || ログイン → My Profile', 'All employees || 全従業員',
  P('1.1 Sign in for the first time || 1.1 初回ログイン', [
    'Open the URL provided by your administrator. Check <b>TEAM TEST</b> or <b>PRODUCTION</b> before working. || 管理者から案内されたURLを開き、作業先が <b>TEAM TEST</b> または <b>PRODUCTION</b> のどちらか確認します。',
    'In Team Test, enter your Registered email and individual Personal test access code. In Production, sign in with TMT ID (the Microsoft or LINE WORKS button). If it says the account is not registered, the screen shows the email to add; tell the administrator and sign in again once you are added. || Team Testでは登録メールと個人用テストアクセスコードを入力します。ProductionではTMT ID（MicrosoftまたはLINE WORKSのボタン）でログインします。未登録と表示された場合は、画面に出るメールを管理者に伝え、登録後にもう一度ログインします。',
    'Wait for Dashboard, then check your name, department and role in the user area. || Dashboardの表示後、ユーザー欄で氏名・部署・役割を確認します。',
    'Select <b>TH / EN / JP</b> in the top bar for your preferred interface language. || 上部の <b>TH / EN / JP</b> から表示言語を選択します。'
  ], 'Your own identity and permitted menus appear without a sign-in error. || 自分の情報と利用可能なメニューが表示され、ログインエラーがないことを確認します。',
    'The source and documentation baseline is 19 September 2026; screenshots were captured in Team Test on 6 September 2026. Available functions depend on the installed release, permissions and project membership. || ソース・資料の基準日は2026年9月19日、画面画像は2026年9月6日にTeam Testで撮影しました。利用可能な機能は導入版、権限、プロジェクトへの所属によって異なります。') +
  P('1.2 Check your profile and sign out || 1.2 プロフィール確認とログアウト', [
    'Open your user menu → <b>My Profile</b>. Check employee ID, email, department, position and permissions. || ユーザーメニュー → <b>My Profile</b> で社員番号、メール、部署、役職、権限を確認します。',
    'You can also change language in Profile. Ask the administrator to correct company-managed fields such as your name or role. || Profileからも言語を変更できます。氏名や役割など会社管理の情報に誤りがあれば管理者へ連絡します。',
    'Use <b>Manage signature</b> for your signature or <b>Open My Work</b> to open assigned work. || <b>Manage signature</b> で署名を管理し、<b>Open My Work</b> で担当業務を開きます。',
    'Save unfinished work before <b>Logout / Sign out</b>, particularly on a shared computer. || 特に共用PCでは、未保存の作業を保存してから <b>Logout / Sign out</b> を選択します。'
  ], 'The selected language is active, or the sign-in page appears after sign-out. || 選択言語への切替、またはログアウト後のログイン画面を確認します。') +
  T(['Permission || 権限', 'Meaning || 意味'], [
    ['Read || 閲覧', 'View records in your scope; this does not grant editing or approval. || 自分の範囲の情報を閲覧できます。編集・承認権限とは別です。'],
    ['Write / Request || 編集・申請', 'Create or edit records allowed by ownership and workflow state. || 担当者と状態に応じて許可された作成・編集を行えます。'],
    ['Review / Approve || レビュー・承認', 'Act only at the authorized step; some documents name individual approvers. || 権限のある工程だけを処理します。承認者が個別指定される書類もあります。'],
    ['Admin || 管理者', 'Admin access does not automatically permit signing for others or using company stamps. || 管理者でも他人の代理署名や社印使用が自動的に許可されるわけではありません。']
  ]))

C('navigation', 'Menus, search and notifications || メニュー・検索・通知', 'Left navigation / top bar || 左メニュー・上部バー', 'All employees || 全従業員',
  P('2.1 Find a document or task || 2.1 書類や業務を探す', [
    'Select a module such as Inquiry, Estimate Cost or Projects. Click a collapsed group heading to expand it. || Inquiry、Estimate Cost、Projectsなどのモジュールを選びます。閉じたグループは見出しを押して展開します。',
    'Search within that module using the document number, customer, job name or item code supported by its search box. || その画面の検索欄に対応する書類番号、顧客名、案件名、品目コードなどで検索します。',
    'Apply available status, customer, owner or date filters. Change rows per page and use the next page when needed. || 状態・顧客・担当・日付などのフィルターを使い、必要に応じて表示件数やページを切り替えます。',
    'If nothing appears, clear search and filters, then select <b>Refresh</b>. || 見つからない場合は検索とフィルターを解除し、<b>Refresh</b> を押します。'
  ], 'Confirm the document number and customer before opening or editing. || 開く・編集する前に番号と顧客が一致することを確認します。',
    'Missing records may be outside your permission or project scope. Do not create a duplicate simply because a search returns nothing. || 権限や所属プロジェクトにより表示されない場合があります。検索結果がないだけで重複登録しないでください。') +
  P('2.2 Read notifications and save reliably || 2.2 通知確認と確実な保存', [
    'Open the bell, review unread notifications and follow an entry to its source task. || ベルを開いて未読通知を確認し、該当業務へ移動します。',
    'Use <b>Mark all as read</b> after reading. Reading is separate from accepting work or approving a document. || 確認後に <b>Mark all as read</b> を使います。既読化は業務の受諾や書類承認ではありません。',
    'Use Save or the page action after editing; wait for success before leaving. || 編集後はSaveまたは実行ボタンを押し、成功表示を待ってから移動します。',
    'If someone else has updated the record, keep a copy of unsaved text, reload the latest version and reconcile the differences before editing again. || 他の人による更新が通知された場合、未保存の文面を控え、最新版を読み直して差分を確認してから編集します。'
  ], 'Reopening shows your saved data and the state resulting from the actual action. || 再度開いて保存内容と処理後の状態を確認します。') +
  P('2.3 Open and search the manual inside the app || 2.3 アプリ内でマニュアルを開いて検索', [
    'Select Employee Manual in the left navigation, or open it from the user menu at the top right. || 左メニューの操作マニュアル、または右上のユーザーメニューから開きます。',
    'The embedded manual follows the TH / EN / JP language selected in the top bar. Use the contents or search to find a menu, task or document. || 内蔵マニュアルは上部バーのTH / EN / JPに合わせて表示されます。目次または検索からメニュー、業務、書類を探します。',
    'Select a screenshot to enlarge it, and use Open full screen when you need more reading space. || 画面画像は選択して拡大でき、広い表示が必要な場合は全画面で開きます。',
    'Use Download manual to keep the single HTML file for offline reading, or use the manual print action to create a PDF. || マニュアルを保存でHTML 1ファイルをオフライン用に保存するか、印刷機能からPDFを作成します。'
  ], 'You can open the required chapter in the app, its language matches the app, and the downloaded file works offline. || アプリ内で必要な章を開け、表示言語がアプリと一致し、保存したファイルをオフラインで閲覧できます。'))

C('daily', 'Daily work by role || 役割別の日常業務', 'Dashboard → relevant task || Dashboard → 対象業務', 'Employees, team leads and support staff || 従業員・チームリーダー・支援担当',
  H('<p>Choose a starting chapter by role. One account may cover several responsibilities.</p> || <p>役割に応じて最初に読む章を選びます。1つのアカウントが複数の業務を担当する場合もあります。</p>') +
  T(['Role || 役割', 'Start of day || 始業時', 'During work and before handover || 作業中・引継ぎ前'], [
    ['Sales / customer coordinator || 営業・顧客窓口', '<a href="#inquiry">Check Inquiry and deadlines</a> || <a href="#inquiry">Inquiryと期限を確認</a>', 'Meeting Log → requirements → visit or estimate → follow-up and handover. || Meeting Log → 要件 → 現地訪問または原価見積 → 追跡・引継ぎ。'],
    ['Engineer / assignee || エンジニア・担当者', '<a href="#my-work">Task inbox</a> and <a href="#assignments">My Assignments</a> || <a href="#my-work">Task inbox</a> と <a href="#assignments">My Assignments</a>', 'Accept work → update progress and actual dates → report problems/replan → submit reports/drawings → await verification. || 受諾 → 進捗・実績日更新 → 問題報告・計画変更 → 報告書・図面提出 → 検収。'],
    ['PM / Planner / engineering lead || PM・計画担当・技術責任者', '<a href="#resources">Check workload</a> and approval queues || <a href="#resources">負荷</a> と承認待ちを確認', 'Approve plans, resolve bottlenecks, review costs/reports/drawings and verify Tasks/Punchlist. || 計画承認、障害解消、原価・報告書・図面の確認、Task・Punchlistの検収。'],
    ['Requesters / PM || 申請者・PM', '<a href="#pr">PRs and the ERP column</a> || <a href="#pr">PRとERP列</a>', 'BOM → PR within module budgets → approval → send to the ERP → follow the PO number from the ERP. || BOM → Module予算内でPR → 承認 → ERPへ送信 → ERPのPO番号を確認。'],
    ['Store / Inventory Controller || 倉庫・在庫管理', '<a href="#receiving">Receipts</a> and <a href="#issues">issues</a> || <a href="#receiving">入庫</a> と <a href="#issues">出庫</a>', 'GRN → confirm receipt → issue material → returns, stock checks and quarantine decisions. || GRN → 入庫確定 → 資材出庫 → 返品・棚卸・隔離品処理。'],
    ['Document owner / signer || 書類担当・署名者', '<a href="#signing">Sign Inbox</a> || <a href="#signing">Sign Inbox</a>', 'Read the file/revision, review or sign your step, and return with reasons when needed. || ファイル・版を確認し、自分の工程でレビュー・署名。必要なら理由付きで差し戻し。'],
    ['Admin / Support category owner || 管理者・Support分類担当', '<a href="#support">Support queue</a> || <a href="#support">Support処理待ち</a>', 'Take and reply to tickets, maintain assigned master data/permissions, record reasons and follow through to closure. || 受付・回答、担当範囲のマスター・権限管理、理由記録、完了まで追跡。']
  ]) + H('<div class="flow"><span>Inquiry</span><b>→</b><span>Visit / Estimate</span><b>→</b><span>Project &amp; Plan</span><b>→</b><span>Purchase / Execute</span><b>→</b><span>Report / Handover</span></div> || <div class="flow"><span>Inquiry</span><b>→</b><span>現地訪問・原価見積</span><b>→</b><span>プロジェクト・計画</span><b>→</b><span>購買・作業</span><b>→</b><span>報告・引渡し</span></div>') +
  N('Cost data is internal. Share estimate exports and cost reports only with appropriate recipients; these figures are not selling prices or profit. || 原価は社内情報です。見積原価の出力や原価報告は適切な相手に共有してください。販売価格や利益を示すものではありません。'))

C('dashboard', 'Dashboard: overview and follow-up || Dashboard：概要とフォロー', 'Dashboard || Dashboard', 'Signed-in users || ログイン済みユーザー',
  P('4.1 Choose your next action || 4.1 次の業務を選ぶ', [
    'Open Dashboard and wait for the current data to load. Check the account and period shown. || Dashboardを開いて読込完了を待ち、表示アカウントと期間を確認します。',
    'Review personal work, due or overdue tasks and the available overview cards. Use the figures to identify priorities. || 自分の業務、期限・遅延業務、概要カードを確認して優先順位を決めます。',
    'Follow a task or shortcut to its source module and verify the record before acting. || 業務やショートカットから元のモジュールへ進み、対象レコードを確認して処理します。',
    'Refresh after changes. If a section fails to load, retry or report the problem before relying on its totals. || 更新後は再読込します。一部が読み込めない場合は再試行または問題報告を行い、未取得の集計で判断しないでください。'
  ], 'You know the next task and can trace it to its source record. || 次に行う業務と元のレコードが明確になります。',
    'Cards vary by role, release and accessible records. A zero or empty display during loading does not prove that no work exists. || カードは役割・導入版・閲覧可能なデータで異なります。読込中のゼロや空欄だけで業務がないと判断しないでください。'))

C('customers', 'Customers, contacts and end users || 顧客・連絡先・エンドユーザー', 'Inquiry → New inquiry / Master Data → Customers || Inquiry → New inquiry / Master Data → Customers', 'Sales / customer data owners || 営業・顧客マスター担当',
  P('5.1 Select a customer and add a contact || 5.1 顧客選択と連絡先追加', [
    'In New inquiry, search existing companies first and check both name and code. || New inquiryで既存会社を先に検索し、名称とコードを確認します。',
    'If absent, select New customer and enter the company name; enter a code or use automatic numbering as offered. || 未登録ならNew customerで会社名を入力し、コードを指定するか画面の自動採番を使います。',
    'Enter company/contact names in Thai, English and Japanese only when the actual names are known, including available title fields. Do not invent translations of names. || 会社・連絡先のタイ語、英語、日本語名は正式情報がある言語だけ入力し、敬称欄も使用します。名前を推測翻訳しないでください。',
    'A contact name is required when entering email, phone, position or department. For an existing company, select a saved contact or add one under the correct Main office / Site. || メール・電話・役職・部署を入力する場合は本人名も必要です。既存会社では登録済み連絡先を選ぶか、正しい本社・拠点に追加します。',
    'Save the contact and select it back into the inquiry. || 連絡先を保存し、Inquiryに戻って選択します。'
  ], 'The selected company/contact appears and your unfinished inquiry data remains. || 会社・連絡先が反映され、入力中のInquiry情報が保持されます。',
    'Position and department belong to each contact. Similar company names are not automatically merged; check spelling before creating one. || 役職と部署は連絡先ごとの情報です。類似会社名は自動統合されないため、新規登録前に表記を確認します。') +
  P('5.2 Distinguish contracting customer and end user || 5.2 契約顧客とエンドユーザーを区別', [
    'Select the Contracting customer as the contractual customer or company placing the work. || Contracting customerには契約相手または発注元を選びます。',
    'Select the End user when the actual operating company is known; otherwise leave it unspecified. || 実際の利用会社が分かる場合にEnd userを選び、不明なら未指定のままにします。',
    'Use the End user company-add form if needed. A company-only form does not require personal contact fields. || 必要ならEnd userの会社追加フォームを使用します。会社専用フォームでは個人連絡先は不要です。',
    'Check the inherited end user when creating a Project. Later, use Edit End user where the record remains editable. || Project作成時にInquiryから引き継いだEnd userを確認します。後で変更する場合は編集可能なレコードでEdit End userを使用します。'
  ], 'The two companies are correct and new reports reference the chosen source. || 2つの会社が正しく区別され、新規報告書が選択した元案件を参照します。',
    'Changing current company data does not rewrite text or evidence in already approved report revisions. || 現在の会社情報を変更しても、承認済み報告書の旧版にある文章や証拠は書き換わりません。') +
  P('5.3 Read a business card image || 5.3 名刺画像から入力を補助', [
    'In a supported customer/contact form, select Choose business card image or Take photo. || 対応する顧客・連絡先フォームで名刺画像の選択または撮影を選びます。',
    'Use a clear, straight image with all text visible. Wait for image preparation and recognition. || 全文字が写った鮮明で正面向きの画像を使い、前処理と文字認識を待ちます。',
    'If several names are detected, select the correct company and person, then apply the suggested data. || 複数候補がある場合は会社と本人を選び、候補情報を適用します。',
    'Review every field, especially Japanese names, email, phone, position and address. Suggestions fill empty fields only. || 日本語名、メール、電話、役職、住所を含め全項目を確認します。候補は空欄だけに反映されます。',
    'Correct the fields and Save normally. If recognition fails, try another image or enter the data manually. || 内容を修正して通常どおり保存します。読取失敗時は別画像または手入力を使います。'
  ], 'The record is stored only after Save and your manual review. || 自分で確認してSaveを押した時点で登録されます。',
    'Recognition runs in the browser; it neither uploads the business card image nor automatically saves a customer. || 文字認識はブラウザー内で行われ、名刺画像のアップロードや顧客の自動保存は行いません。') +
  P('5.4 Start tracking sales work in CRM || 5.4 CRMで営業案件の追跡を始める', [
    'Open <b>CRM &amp; Sales → Customers · 360°</b> and search by company name or code before creating a customer, to avoid duplicates. || <b>CRM &amp; Sales → Customers · 360°</b> を開き、新規作成前に会社名またはコードで検索して重複を防ぎます。',
    'If the customer is absent, use <b>New customer</b>, save the company, then add the correct Site and Contact. || 未登録なら <b>New customer</b> で会社を保存し、実際の拠点と担当者に合うSiteとContactを追加します。',
    'When a sales opportunity begins, open <b>Opportunities → New opportunity</b>. Select customer, name, Sales Owner and Stage; add Technical Owner, expected value and close date when known and permitted. || 商談が始まったら <b>Opportunities → New opportunity</b> で顧客、案件名、Sales Owner、Stageを選び、分かる範囲と権限に応じてTechnical Owner、見込金額、完了予定日を入力します。',
    'Open the saved opportunity and verify Customer, Stage, Owner, Customer need and Expected scope before the team relies on it. || 保存したOpportunityを開き、Customer、Stage、Owner、Customer need、Expected scopeを確認してから共有情報として使用します。',
    'Use <b>Pipeline</b> to review work by Stage and <b>CRM Dashboard</b> for open opportunities, follow-ups, overdue work, estimating and submitted proposals. || <b>Pipeline</b> でStage別に確認し、<b>CRM Dashboard</b> で進行中、要追跡、期限超過、見積中、Proposal提出済みを確認します。'
  ], 'Customer, Contact and Opportunity are linked, with one shared owner, stage and key information. || Customer、Contact、Opportunityが紐づき、担当・段階・主要情報をチームで共有できます。',
    'CRM visibility depends on scope and permissions; some roles cannot see commercial values. Clear filters and check access before creating a duplicate. || CRMの表示範囲は権限に依存し、一部役割では金額を閲覧できません。重複作成前にフィルター解除と権限確認を行います。') +
  P('5.5 Record activities, follow up and create an Inquiry || 5.5 活動記録・フォロー・Inquiryへの引継ぎ', [
    'After a meeting, call, email, site visit or new information, use <b>Activities → New activity</b>. Record type, time, owner, summary, participants, decisions and action items factually. || 会議、電話、メール、訪問、新情報の後は <b>Activities → New activity</b> で種類、日時、担当、要約、参加者、決定事項、Action itemsを事実どおり記録します。',
    'Create a <b>Next Action / Follow-up</b> in the opportunity with action, Owner, Due date, Priority and Status. Set <b>Done</b> only after completion. || Opportunityで作業内容、Owner、Due date、Priority、Statusを持つ <b>Next Action / Follow-up</b> を作成し、実完了後だけ <b>Done</b> にします。',
    'Start the day in <b>My Work</b> or CRM Dashboard, check overdue, due-soon and waiting-customer items, then update the source opportunity. || <b>My Work</b> またはCRM Dashboardから期限超過、期限間近、顧客待ちを確認し、元のOpportunityを更新します。',
    'Keep Stage aligned with facts, such as Requirement, Estimating, Proposal or Negotiation. || Requirement、Estimating、Proposal、Negotiationなど、実際の状況に合わせてStageを更新します。',
    'When ready for engineering, open the opportunity and select <b>Create Inquiry</b>. Verify Customer, Owner, Due date and Project type, then continue requirements, site visit and estimate from the linked Inquiry. || 技術引継ぎの準備後、Opportunityで <b>Create Inquiry</b> を選び、Customer、Owner、Due date、Project typeを確認して保存し、紐づくInquiryから要件・現地訪問・原価見積を進めます。'
  ], 'The latest activity is recorded, the next work has an owner and due date, and the Inquiry traces back to its opportunity. || 最新活動が記録され、次作業に担当と期限があり、Inquiryから元Opportunityを追跡できます。',
    'CRM tracks relationships and sales work; Inquiry captures technical intake and requirements. Creating an Inquiry does not approve an estimate or create a project automatically. || CRMは顧客関係と営業案件を追跡し、Inquiryは技術受付と要件を管理します。Inquiry作成だけで見積承認やProject作成は行われません。'))

C('inquiry', 'Inquiry: intake and requirements || Inquiry：案件受付と要件整理', 'Inquiry || Inquiry', 'Sales / estimate owners / authorized users || 営業・原価見積責任者・権限保有者',
  P('6.1 Create the customer inquiry || 6.1 顧客案件を登録', [
    'Open Inquiry → New inquiry. Find the customer and select the contact. || Inquiry → New inquiryで顧客と連絡先を選びます。',
    'Enter the job title, required main fields and estimate deadline; verify owner and priority. || 案件名、必須の基本項目、見積期限を入力し、担当者と優先度を確認します。',
    'Expand additional details for work type, RFQ reference, End user and other known information. || 追加情報を開き、業務種類、RFQ番号、End userなど分かっている情報を入力します。',
    'Describe requirements and scope for engineering, create the record, then note its Inquiry number and open the details. || 技術部門に伝わる要件・範囲を記載して作成し、Inquiry番号を控えて詳細を開きます。'
  ], 'The inquiry has a number and the correct customer, job and owner. || 採番され、顧客・案件・担当者が正しいことを確認します。') +
  P('6.2 Keep requirements, meeting logs and attachments || 6.2 要件・議事録・添付資料を整理', [
    'Read Overview for the owner and initial information. || Overviewで担当者と登録時の情報を確認します。',
    'Requirement displays the recorded problem, scope, technical needs, site, standards and constraints. Add new information through Meeting Log/attachments and coordinate with the owner. || Requirementで課題、範囲、技術要件、場所、規格、制約を読みます。追加情報はMeeting Log・添付資料に記録し、担当者と調整します。',
    'In Meeting Log, record date, meeting format, attendees, agreements, open questions and actions with owners and due dates. || Meeting Logに日付、会議形式、出席者、合意、未決事項、担当者・期限付きアクションを記録します。',
    'In Attachments, choose a document category and upload RFQ, specifications, drawings or layouts. Check that downloads work. || Attachmentsで分類を選び、RFQ・仕様書・図面・レイアウトなどをアップロードし、ダウンロードを確認します。',
    'Use Activity to inspect the change history. || Activityで変更履歴を確認します。'
  ], 'A colleague can understand the scope, agreements and remaining work from this inquiry. || 同じInquiryから他の担当者が範囲・合意・残作業を理解できます。') +
  P('6.3 Continue to a visit or estimate || 6.3 現地訪問・原価見積へ進む', [
    'When ready to estimate, use Create estimate or the Estimate Cost tab. || 見積可能ならCreate estimateまたはEstimate Costタブを使います。',
    'When a site survey is needed, use Request site visit or the visits/results tab. || 現地調査が必要なら訪問申請ボタンまたは訪問・結果タブを使います。',
    'Track the request and survey through the same inquiry, then estimate from that source. || 同じInquiryで申請と調査結果を追跡し、その案件から見積を行います。',
    'If an estimate is already linked, open it, check its revision and use the revision workflow when changes require it. || 既存の見積がリンクされていれば版を確認し、必要な変更は改訂手順で行います。'
  ], 'Visits, survey results and the estimate remain linked to one inquiry. || 訪問申請・調査結果・原価見積が同じInquiryに紐づきます。',
    'Sales Intake is not a separate primary menu in this release. Legacy requests remain accessible under Site Visit → requests/data review. || この版ではSales Intakeは独立した主メニューではありません。旧申請はSite Visitの申請・情報確認から開けます。') +
  P('6.4 Change ownership and opportunity qualification || 6.4 担当者と案件確度を更新', [
    'Open the inquiry and use its owner/assignment action to select an authorized new owner. || Inquiryの担当者・割当操作を開き、選択可能な新担当者を指定します。',
    'Use Qualification to enter the opportunity grade, probability from 0 to 100 and a supporting note. || Qualificationで案件評価、0～100の確率、根拠メモを入力します。',
    'Save each action and recheck Overview and Activity. || 各操作を保存し、OverviewとActivityで確認します。'
  ], 'The owner and qualification reflect the agreed decision, with history. Probability and Customer Interest Grade are separate values. || 合意した担当者と確度が反映され、履歴が残ります。確率とCustomer Interest Gradeは別の値です。'))

C('visit-request', 'Site visit request and readiness || 現地訪問申請と準備確認', 'Inquiry → visits/results; Site Visit → requests/data review || Inquiry → 訪問・結果；Site Visit → 申請・情報確認', 'Sales / technical reviewers || 営業・技術審査担当',
  P('7.1 Prepare a request for technical review || 7.1 訪問申請を準備して技術審査へ', [
    'Start from Inquiry. Check copied customer, site, contact, requirements, owner, priority and response deadline. || Inquiryから開始し、引継いだ顧客、現場、連絡先、要件、担当、優先度、回答期限を確認します。',
    'Enter a site name and usable address plus a contact with phone or email. || 現場名、到着できる住所、電話またはメールのある連絡先を入力します。',
    'Describe the current problem and expected outcome with at least 20 characters in each field. Select at least one visit objective. || 現状の課題と期待する成果を各20文字以上で記載し、訪問目的を1つ以上選びます。',
    'Add machines, existing systems, required skills, customer availability, site access/PPE and available photos or drawings. || 機械、既存システム、必要スキル、顧客の希望日時、入場条件・保護具、写真・図面を追加します。',
    'Review Readiness and resolve all blockers. Save drafts while gathering information; submit for Technical Review when ready. || Readinessの必須不足を解消します。情報収集中は下書き保存し、準備完了後にTechnical Reviewへ提出します。'
  ], 'The request becomes Pending Technical Review and is visible to the reviewer. || Pending Technical Reviewとなり、審査担当に表示されます。',
    'Warnings identify useful additions; blockers prevent submission. Do not invent content just to pass validation. || Warningは推奨情報、Blockerは提出を妨げる不足です。条件を通すための架空情報は入力しないでください。') +
  P('7.2 Review technical readiness || 7.2 技術的な準備を審査', [
    'Open Site Visit → requests/data review → Technical Review Queue. || Site Visit → 申請・情報確認 → Technical Review Queueを開きます。',
    'Read Requirement, Machine &amp; Site, attachments and review history. || 要件、機械・現場、添付、審査履歴を確認します。',
    'Record the review outcome, skill/visit suitability and guidance. Return incomplete requests with specific information needed. || 判定、スキル・訪問の適合性、指示を記録します。不足があれば必要情報を明示して差し戻します。',
    'When ready, confirm the state that permits scheduling. The coordinator then schedules the date and team in Site Visit. || 準備完了なら日程調整を許可する状態にし、調整担当がSite Visitで日時とチームを設定します。'
  ], 'The decision is explicit, for example More Information Required or Ready to Schedule. || More Information RequiredまたはReady to Scheduleなど、結果が明確になります。') +
  N('A request and its appointment have separate states. Check the reason for On Hold, Cancelled or Closed before proceeding. Link legacy unlinked requests only through supported actions and to the same customer. || 申請と訪問予定は別の状態を持ちます。On Hold・Cancelled・Closedの場合は理由を確認します。未紐付けの旧申請は画面の対応操作で同じ顧客にリンクします。'))

C('visits', 'Site Visit: team, appointment and survey || Site Visit：チーム編成・日程・調査', 'Site Visit || Site Visit', 'Coordinators / engineering leads / assigned engineers || 調整担当・技術責任者・担当エンジニア',
  P('8.1 Prepare the team and confirm the appointment || 8.1 チームを準備して訪問を確定', [
    'Open a request ready to schedule and create/open its linked Site Visit. || 日程調整可能な申請から、紐づくSite Visitを作成または開きます。',
    'In Preparation, set date/time, site, type and responsible people. Check skills and availability. || 準備工程で日時、場所、種類、担当者を設定し、スキルと空き状況を確認します。',
    'Assign engineers and review individual responses. Coordinate information requests or proposed new times before adjusting the appointment. || 技術者を割り当てて各人の回答を確認し、追加情報依頼や日時提案を調整して予定を修正します。',
    'Record actual customer confirmation and check the brief, contacts, access instructions and required documents. || 実際の顧客確認を記録し、概要、連絡先、入場手順、持参資料を確認します。',
    'Before travelling, verify the confirmed appointment and your own accepted assignment. || 出発前に訪問確定と自分の担当受諾を確認します。'
  ], 'Time, team and required team/customer confirmations are complete. || 日時、チーム、必要な社内・顧客確認が揃っています。') +
  P('8.2 Check in and record the survey || 8.2 チェックインと調査記録', [
    'Open your appointment and Check in on arrival. Record actual company and customer attendees. || 到着時に自分の訪問を開いてCheck inし、実際の自社・顧客参加者を記録します。',
    'Use the location action if you want to include coordinates. Check-in remains possible if location cannot be read. || 位置情報を付ける場合は取得ボタンを使います。取得できなくても位置情報なしでCheck inできます。',
    'In Survey, work through checklist categories and filter unanswered required questions. || 調査工程で分類別チェックリストを記入し、必須未回答のフィルターで不足を確認します。',
    'Record answers, notes, findings, measured values, units, severity and relevant evidence files. || 回答、メモ、発見事項、測定値、単位、重要度、証拠ファイルを記録します。',
    'Check autosave status. Retry failed saves and wait for success before Check out with a closing note. || 自動保存を確認し、失敗時は再試行します。保存完了後に終了メモを記入してCheck outします。'
  ], 'Times, answers and evidence remain present after reopening the visit. || 再度開いて時間・回答・証拠が保存されていることを確認します。',
    'Zero is a valid numeric answer. Survey fields may become read-only during report review or after closure. || 数値の0は有効な回答です。報告書審査中や完了後は調査欄が閲覧専用になる場合があります。') +
  P('8.3 Handle appointment changes || 8.3 訪問予定の変更', [
    'Review current state and history before changing dates, assignees or using available cancel/close actions. || 日程・担当変更や取消・終了操作の前に現在の状態と履歴を確認します。',
    'Record the reason and facts the team needs, such as customer postponement or a no-show. || 顧客都合の延期や不在など、理由とチームに必要な事実を記録します。',
    'Recheck relevant acceptance and confirmation requirements for the new state. || 変更後の状態に必要な受諾・確認を再確認します。'
  ], 'The appointment reflects actual events with history; no duplicate appointment is used to bypass the workflow. || 実際の状況と履歴が反映され、手順回避のための重複予定を作成しません。'))

C('assignments', 'My Assignments and survey reports || My Assignmentsと現地調査報告', 'My Assignments / Site Visit → report and review || My Assignments / Site Visit → 報告・審査', 'Assigned engineers / report reviewers || 担当技術者・報告書審査者',
  P('9.1 Respond to your site assignment || 9.1 現地業務の割当に回答', [
    'Open My Assignments or the site-visit shortcut in My Work. || My AssignmentsまたはMy Workの現地業務ショートカットを開きます。',
    'Open an awaiting-response item and read Brief and the appointment time. || 回答待ちを開き、Briefと日時を確認します。',
    'Use Accept or decline and choose Accepted, Declined, Information Requested or New Time Proposed. || Accept or declineから受諾、辞退、情報依頼、別日時提案の該当回答を選びます。',
    'Add a note, particularly for decline or information requests. Check the item under today/upcoming as appropriate. || 特に辞退・情報依頼にはメモを添え、日程に応じた今日・今後の一覧を確認します。',
    'Use On site and Report for work and reporting on the same appointment. || 同じ訪問のOn siteとReportで作業・報告を行います。'
  ], 'Your own account records your response accurately. || 割当本人のアカウントで回答が正しく記録されます。') +
  P('9.2 Draft, review and revise a survey report || 9.2 調査報告書の作成・審査・改訂', [
    'Open the Site Visit report stage; create or reopen its draft and review survey data and attachments. || Site Visitの報告工程で下書きを作成または開き、調査情報と添付を確認します。',
    'Complete Visit summary, Engineer conclusion, Recommended solution and Next step, plus additional sections relevant to the work. || Visit summary、Engineer conclusion、Recommended solution、Next stepの4項目と必要な追加項目を記入します。',
    'Summary and Conclusion each need at least 20 characters for submission. Reconcile conclusions with measurements, then Save draft. || 提出にはSummaryとConclusionが各20文字以上必要です。測定結果と結論を照合し、下書き保存します。',
    'Submit for review. An authorized reviewer selects Approved or Revision Requested, giving clear reasons for changes. || 審査へ提出します。権限者がApprovedまたはRevision Requestedを選び、修正理由を明示します。',
    'Follow the available edit/revision action, review Change summary and resubmit after requested changes. || 表示される編集・改訂操作に従い、変更概要を確認して修正後に再提出します。',
    'After approval, record the customer representative’s actual acknowledgement and track actions with owner, due date and status. || 承認後、顧客代表の実際の確認を記録し、担当・期限・状態付きアクションを追跡します。'
  ], 'The reviewed report, revision history and follow-up remain linked to the original Inquiry. || 審査済み報告書、版履歴、フォロー業務が元のInquiryに紐づきます。',
    'Site Visit reports live in the visit. Service/UAT/Installation/Inspection/POC reports and customer signing links use the separate Reports workflow. || 現地調査報告は訪問内にあります。Service・UAT・Installation・Inspection・POC報告と顧客署名リンクは別のReports手順です。'))

C('estimate', 'Estimate Cost: organize project costs || Estimate Cost：原価項目の作成・整理', 'Estimate Cost / Inquiry → Estimate Cost || Estimate Cost / Inquiry → Estimate Cost', 'Estimate owners / assigned engineers / engineering managers || 見積責任者・担当技術者・技術管理者',
  P('10.1 Open the workspace and structure costs || 10.1 作業画面を開いて原価を構成', [
    'Create an estimate from Inquiry or open Estimate Cost. Verify Inquiry/Estimate numbers, revision, owner and deadline. || Inquiryから見積を作成するかEstimate Costを開き、番号、版、責任者、期限を確認します。',
    'Read Summary, then use Cost Items to organize Category → Module → Item around actual subsystems. || Summaryを確認し、Cost Itemsで実際のサブシステムに合わせてCategory → Module → Itemを構成します。',
    'Use Add item or quick entry. Enter description, brand, model, specification, quantity, unit and unit cost. || Add itemまたは簡易入力で説明、ブランド、型式、仕様、数量、単位、単価を入力します。',
    'Select supplier and price source with reference number, source job, price date, item owner, status and relevant notes. || 仕入先、価格情報源、参照番号、参照案件、価格日、担当者、状態、必要メモを設定します。',
    'Save and check line totals and summary. Edit/delete only in a writable revision. || 保存後に明細合計と総額を確認し、編集・削除は編集可能な版だけで行います。'
  ], 'Items are in the correct module; quantity × unit cost agrees with line totals and Summary. || 正しいModuleに項目が入り、数量×単価が明細・Summaryと一致します。',
    'Do not multiply module sets twice when a template already scales item quantities. Some multi-item entry paths can save only part of a batch; inspect successful rows before retrying. || Templateで数量がセット数倍される場合は二重計算しないでください。複数追加の一部だけ保存される経路では、再試行前に成功済み行を確認します。') +
  P('10.2 Use reference costs and review totals || 10.2 参考原価と全体確認', [
    'Search prior prices or use item/template tools after checking model and scope. || 型式と範囲を確認してから過去価格や項目・Template機能を使います。',
    'Filter or open modules from Summary to inspect each subsystem. || SummaryからModuleを絞り込み・開き、各システムを確認します。',
    'For missing prices, enter a meaningful status/note and follow up in Waiting Supplier Price. || 未取得価格には状態・説明メモを記載し、Waiting Supplier Priceで追跡します。',
    'Review engineering, installation, travel, accommodation, other costs and contingency for omissions or double counting. || 技術、設置、旅費、宿泊、その他、予備費を確認し、漏れや二重計上を防ぎます。',
    'Use Export when needed; verify downloaded filename, estimate number and revision. || 必要に応じてExportし、ファイル名、見積番号、版を確認します。'
  ], 'Each cost can be traced to an item, price source and revision. || 各原価を項目、価格情報源、版まで追跡できます。',
    'This export contains internal cost, not a customer selling quotation. || この出力は社内原価であり、顧客向け販売見積書ではありません。'))

C('effort', 'Man-hours, expenses and contingency || 工数・経費・予備費', 'Estimate → Engineering Man-hour / Other Project Cost || Estimate → Engineering Man-hour / Other Project Cost', 'Cost estimators || 原価見積担当',
  P('11.1 Record labor in work packages || 11.1 Work packageに労務費を入力', [
    'Open Engineering Man-hour and create a Work package or add an activity to an existing package. || Engineering Man-hourでWork packageを作成するか、既存packageにActivityを追加します。',
    'Choose Engineering or Installation &amp; Service as cost type, and Internal or Supplier as provider. || 原価種類をEngineeringまたはInstallation &amp; Service、提供元をInternalまたはSupplierから選びます。',
    'Enter activity, department, level, engineer count, man-days per person, hours/day and responsible person. || 作業、部署、レベル、人数、1人当たり日数、1日当たり時間、担当者を入力します。',
    'Internal work uses Engineering Rate. For suppliers, enter supplier, quotation reference, price date and quoted rate. || 社内作業はEngineering Rateを使用します。外注は仕入先、見積番号、価格日、提示単価を入力します。',
    'Save and inspect package allocation, man-hours and line cost. || 保存し、package、工数、明細原価を確認します。'
  ], 'Man-hours = people × days/person × hours/day. Labor cost = people × days/person × daily rate. || 工数＝人数×1人当たり日数×時間/日。労務費＝人数×1人当たり日数×日単価です。',
    'Training example: 2 people × 3 days × 8 hours = 48 person-hours; at THB 2,000/person/day, cost is THB 12,000. Real rates must come from the approved master. || 練習例：2人×3日×8時間＝48人時。2,000バーツ/人日なら12,000バーツです。実際は承認済みマスター単価を使います。') +
  P('11.2 Add associated and other project costs || 11.2 関連経費とその他原価を追加', [
    'Add package expenses such as travel, accommodation, per diem, transportation or equipment rental. || packageに旅費、宿泊、日当、輸送、機材レンタルなどを追加します。',
    'Enter type, description, quantity, unit, unit cost, supplier/reference and owner as offered. || 種類、説明、数量、単位、単価、仕入先・参照、担当者を入力します。',
    'Use Other Project Cost for costs outside existing items; record category and a traceable reason. || 他に含まれない費用はOther Project Costに分類と確認可能な理由を付けて登録します。',
    'Set the authorized Contingency rate, save and verify the calculated amount. || 許可されたContingency rateを設定して保存し、計算額を確認します。',
    'Return to Summary and check that the same travel/accommodation cost is not entered both as a Cost item and an Expense. || Summaryに戻り、同じ旅費・宿泊費をCost itemとExpenseで二重計上していないか確認します。'
  ], 'All cost components have a source and agree with the saved system totals. || 全原価に根拠があり、保存後のシステム合計と一致します。'))

C('estimate-import', 'Import Excel estimates and use module templates || Excel原価見積の取込とModule Template', 'Estimate → Cost Items → Import / Module Templates || Estimate → Cost Items → Import / Module Templates', 'Estimate owners / authorized template maintainers || 見積責任者・Template管理権限者',
  P('12.1 Import an Excel estimate || 12.1 Excel原価見積を取り込む', [
    'Open a writable estimate in Draft, Engineering Input or Revision Required → Cost Items → Import. || Draft、Engineering Input、Revision Requiredの編集可能な見積でCost Items → Importを開きます。',
    'Select a supported company <b>.xlsx</b> file up to <b>20 MB</b>. Calculate and save it in Excel first, then wait for Preview. || 対応する会社書式の <b>.xlsx、20 MB以下</b> を選びます。事前にExcelで再計算・保存し、Previewを待ちます。',
    'Check source customer/project, price date, hours/day, categories, included/excluded rows and totals against the workbook. || 元顧客・案件、価格日、時間/日、分類、取込・除外行、合計を元ブックと照合します。',
    'Verify internal labor going to Man-hour, outsourced work going to Cost items, and customer-supplied items referenced at zero purchase cost. || 社内労務がMan-hour、外注がCost itemに入り、顧客支給品の購入原価が0で参照されることを確認します。',
    'Confirm import only after reconciliation. Check Cost Items, Man-hour, Summary and Import history. || 照合後にConfirm importし、Cost Items、Man-hour、Summary、取込履歴を確認します。'
  ], 'An import receipt and verified totals appear in the same estimate revision. || 同じ見積版に取込結果と確認済み合計が記録されます。',
    'The whole-workbook importer expects the supported Summary cost layout, with at most 1,000 rows; it does not support every Excel layout. Use the offered CSV/TSV/XLSX table importer for column-header tables. Formulas/external links are not executed and the original workbook bytes are not retained by this estimate importer; keep the source separately. Imports do not approve estimates. On errors or conflicts, correct the source or reload the latest revision and review Preview again. || ブック取込は対応するSummary cost書式・最大1,000行が対象で、全Excel書式に対応するわけではありません。列見出し形式は画面のCSV/TSV/XLSX表取込を使います。数式・外部リンクは実行せず、この見積取込では元ブック本体を保存しないため別途保管します。取込で承認は行われません。エラー・競合時は元データ修正または最新版再読込後、Previewを再確認します。') +
  P('12.2 Maintain and apply module templates || 12.2 Module Templateを管理・適用', [
    'Open Module Templates, search/filter Discipline and Status, then read template details. || Module Templatesで分野・状態を検索・絞り込みし、詳細を確認します。',
    'Authorized users can create a template with header and per-set items, or copy/edit an existing template. || 権限者は見出しと1セット分の明細を登録し、既存Templateの複製・編集も行えます。',
    'In Estimate → Cost Items, choose a template, review items, set module name and number of sets, then apply it. || Estimate → Cost ItemsでTemplateを選び、内容、Module名、セット数を確認して適用します。',
    'Save a reusable estimate module as a template after checking its prices and suppliers. || 再利用可能な見積Moduleは価格・仕入先を確認してTemplate保存します。',
    'Authorized maintainers can Retire obsolete templates and confirm a suitable replacement for users. || 管理権限者は旧TemplateをRetireし、代替版を確認します。'
  ], 'Added items retain template provenance; later template edits do not rewrite existing estimates. || 追加項目にTemplate参照が残り、後のTemplate変更で既存見積が変わることはありません。'))

C('estimate-review', 'Estimate assignment, validation, approval and revisions || 見積の割当・検証・承認・改訂', 'Estimate → Assignment / Validation / Engineering Review || Estimate → Assignment / Validation / Engineering Review', 'Owners / section assignees / approvers || 責任者・分類担当者・承認者',
  P('13.1 Assign estimate work || 13.1 原価見積の作業を割り当てる', [
    'In Assignment, add responsibility for a section without an owner. || Assignmentで未担当の分類に割当を追加します。',
    'Choose Section, Owner, optional Support and Due date. A section can be assigned before cost items exist. || Section、Owner、任意のSupport、期限を選びます。原価項目がなくても割当できます。',
    'Save; assignees then update status, progress and comments within their permissions. || 保存後、担当者が権限内で状態・進捗・コメントを更新します。',
    'Read save and email results separately. If email is failed or disabled, the coordinator should notify the assignee through the team’s channel. || 保存結果とメール結果を分けて確認します。メール失敗・無効時は調整担当がチームの連絡手段で担当者へ伝えます。'
  ], 'The correct section displays the assignment and deadline. || 対象分類に担当と期限が表示されます。',
    'Email is disabled in Team Test. A successful save remains valid if email fails. Changing only status, progress or deadline does not automatically resend email. || Team Testではメール送信を無効にしています。メール失敗でも保存成功した業務は残ります。状態・進捗・期限だけの変更では自動再送されません。') +
  P('13.2 Validate and submit for engineering review || 13.2 検証して技術承認へ提出', [
    'Open Validation, distinguish Critical from Warning and follow links to correct Cost Items, Man-hour or Other Cost. || ValidationでCriticalとWarningを区別し、Cost Items・Man-hour・Other Costを修正します。',
    'Check quantities, units, price sources/dates, suppliers, labor rates and scope completeness. || 数量、単位、価格情報源・日付、仕入先、労務単価、範囲の完全性を確認します。',
    'Reconcile Summary and Assignment, then Submit when allowed. || SummaryとAssignmentを照合し、許可された段階でSubmitします。',
    'The approver reviews scope and cost in Engineering Review and chooses Approve or Request revision with a clear reason. || 承認者はEngineering Reviewで範囲と原価を確認し、Approveまたは理由付きRequest revisionを選びます。'
  ], 'Status and history show the decision, with no unresolved Critical blocking the action. || 判定が状態・履歴に残り、処理を妨げるCriticalが解消されています。') +
  P('13.3 Revise locked estimates and compare versions || 13.3 確定見積の改訂と版比較', [
    'Read Revision History for prior versions, reasons, actors and totals. || Revision Historyで旧版、理由、実施者、合計を確認します。',
    'Use Create revision when permitted and describe the reason and changes. || 許可されるCreate revisionで改訂理由と変更内容を記載します。',
    'Edit the new revision, then choose source/target versions in Compare Revision to check differences. || 新版を編集し、Compare Revisionで比較元・先を選んで差分を確認します。',
    'Run Validation and resubmit through approval. || Validationを確認し、再承認へ提出します。'
  ], 'Old versions retain history and the new revision has its own reason and review. || 旧版の履歴が残り、新版には独自の理由と審査結果が付きます。',
    'Approved/Locked costs cannot be edited directly. Projects and procurement documents may reference an earlier snapshot; always check the revision. || Approved・Lockedは直接編集できません。Projectや購買書類が旧版スナップショットを参照する場合があるため、必ず版を確認します。'))

C('pricing', 'Reference prices and supplier quotations || 参考価格と仕入先見積書', 'Price Library / Supplier Quotation / Waiting Supplier Price || Price Library / Supplier Quotation / Waiting Supplier Price', 'Estimators / Purchasing || 見積担当・購買',
  P('14.1 Find prices and history || 14.1 価格と履歴を探す', [
    'Search Price Library by item code, description, brand, model or supplier and apply available filters. || Price Libraryでコード、説明、ブランド、型式、仕入先を検索・絞り込みします。',
    'Match units, model, specifications, price date and source to the item being estimated. || 対象項目と単位、型式、仕様、価格日、情報源を照合します。',
    'Open offered price details/history to review earlier references and trends. || 価格詳細・履歴で過去の参照と推移を確認します。',
    'If some estimates failed to load, Refresh or resolve access before treating the list as complete. || 一部見積の読込失敗時は再読込やアクセス確認を行い、不完全な一覧を全データとみなさないでください。'
  ], 'The selected reference includes a date and document number; an item name alone is insufficient. || 日付と参照番号を持つ価格を選び、品名だけで古い価格を流用しません。') +
  P('14.2 Register a supplier quotation || 14.2 仕入先見積書を登録', [
    'Open Supplier Quotation and its upload/add action. || Supplier Quotationの追加・アップロード操作を開きます。',
    'Choose the supplier and enter reference number, received date, expiry, currency, amount and Inquiry/Project fields. || 仕入先、番号、受領日、有効期限、通貨、金額、Inquiry・Projectを入力します。',
    'Select the original file, review the fields and save. || 原本を選択し、内容を確認して保存します。',
    'Find the saved entry, check validity and download the original before referencing its prices in an estimate. || 登録を検索し、有効性と原本ダウンロードを確認してから価格を見積に参照します。'
  ], 'Register and original file match. Uploading does not automatically update every estimate. || 台帳と原本が一致します。アップロードだけで各見積の原価は更新されません。') +
  P('14.3 Resolve waiting prices at their source || 14.3 元データを修正して価格待ちを解消', [
    'Search Waiting Supplier Price by supplier, item or estimate number. || Waiting Supplier Priceで仕入先、品目、見積番号を検索します。',
    'Read the reason: zero/missing price, no price date, or price older than 180 days. || 価格0・未設定、価格日なし、180日超の古い価格のいずれかを確認します。',
    'Follow up with the supplier, then update price, date and reference in a writable source estimate revision. || 仕入先へ確認し、元見積の編集可能な版で価格・日付・参照を更新します。',
    'Return to the waiting list and Refresh. || 一覧に戻ってRefreshします。'
  ], 'The item leaves the waiting criteria when source data is complete. || 元データが条件を満たすと価格待ちの対象から外れます。',
    'This view is derived from supplier-linked cost items. It does not dispatch RFQs or change a cost item’s status automatically. || 仕入先付き原価項目から算出する画面であり、RFQ自動送信や項目状態の自動変更は行いません。'))

C('projects', 'Projects and project documents || プロジェクトと関連書類', 'Projects → Overview || Projects → Overview', 'PM / authorized project users / members || PM・プロジェクト権限者・メンバー',
  P('15.1 Create a project || 15.1 プロジェクトを作成', [
    'Open Projects → the <b>Overview</b> tab → <b>Create project</b>. || Projects → <b>Overview</b>タブ → <b>Create project</b>を開きます。',
    'Work with an estimate: select an approved estimate within your scope; verify customer, job and revision. || 見積がある案件：自分の範囲の承認済み見積を選び、顧客、案件、版を確認します。',
    'Work without an estimate (Application team, PM or Admin): choose <b>Without an estimate</b>, then pick the customer, name the project and choose its type. || 見積がない案件（Applicationチーム、PM、Admin）：<b>見積なし</b>を選び、顧客を選択し、案件名と案件区分を入力します。',
    'Complete Customer PO number, PO date, Project manager, Lead engineer, Start date, Target delivery and Site. Delivery must not precede the start. || 顧客PO番号、PO日、PM、Lead engineer、開始日、目標納期、現場を入力します。納期は開始日以降にします。',
    'Check Contracting customer and End user, then save. If saving fails, the message appears beside the buttons and everything you entered stays. || 契約顧客とEnd userを確認して保存します。保存できない場合はボタンの横に理由が表示され、入力内容はそのまま残ります。',
    'After saving, the PM, Lead engineer and team plan members get an in-app notification and an email (not the person who created it). Anyone later made a PIC of a task is told the same way. || 保存後、PM、Lead engineer、チーム計画のメンバーにアプリ内通知とメールが届きます（作成者を除く）。後からタスクのPICになった人にも同様に通知されます。',
    'Find the new project, check its number and open Documents to inspect its prepared folders. || 作成したProjectの番号を確認し、Documentsで用意されたフォルダーを確認します。'
  ], 'The project references the correct estimate revision, or its own customer when there is no estimate, and has 15 standard folders. || 正しい見積版、または見積がない場合は指定した顧客に紐づき、標準15フォルダーが作成されます。') +
  P('15.2 Store and download files || 15.2 ファイルの保管とダウンロード', [
    'Select Documents on the project row and choose the appropriate folder. || Project行のDocumentsを開き、内容に合うフォルダーを選びます。',
    'Choose the file and enter any required type/notes; check the filename and destination before uploading. || ファイル、必要な種類・メモを指定し、アップロード前に名前と保存先を確認します。',
    'Wait for success, locate the file and check that the downloaded file opens correctly. || 成功を待ち、一覧とダウンロードしたファイルの正常表示を確認します。',
    'For drawings requiring approval, use Import Drawing from the source task as described in the signing chapter. || 承認が必要な図面は署名章に従って元TaskからImport Drawingを使い、作成担当とのリンクを維持します。'
  ], 'Authorized teammates can find the file in the same folder. || 権限のあるメンバーが同じフォルダーからファイルを見つけられます。',
    'Storage depends on the environment: Team Test may use local test storage; Production uses company-configured storage. Uploading a file does not approve it. || 保存先は環境によります。Team Testではローカルのテスト領域、Productionでは会社設定の保存先を使います。アップロードだけでは承認されません。') +
  T(['Code || 番号', 'Folder || フォルダー', 'Contents || 内容'], [
    ['00 || 00', 'To do list || To do list', 'Tasks and open issues || 業務と未解決事項'],
    ['01 || 01', 'Concept Design and Proposal || Concept Design and Proposal', 'Concepts and proposals || 構想・提案'],
    ['02 || 02', 'Drawing || Drawing', 'Drawings and layouts || 図面・レイアウト'],
    ['03 || 03', 'Estimate cost || Estimate cost', 'Cost estimates and reference revisions || 原価見積・参照版'],
    ['04 || 04', 'Quote || Quote', 'Related quotations || 関連見積書'],
    ['05 || 05', 'PO || PO', 'Purchase orders || 発注書'],
    ['06 || 06', 'Specifications and Documentation || Specifications and Documentation', 'Requirements and standards || 仕様・規格'],
    ['07 || 07', 'Development || Development', 'Programs, settings and development || プログラム・設定・開発'],
    ['08 || 08', 'Schedule || Schedule', 'Work schedules || 工程表'],
    ['09 || 09', 'Installation || Installation', 'Installation records || 設置記録'],
    ['10 || 10', 'Report || Report', 'Reports || 報告書'],
    ['11 || 11', 'Manual and Document || Manual and Document', 'Operation and maintenance manuals || 操作・保守マニュアル'],
    ['12 || 12', 'DATA &amp; EXAMPLE || DATA &amp; EXAMPLE', 'Data and examples || データ・例'],
    ['13 || 13', 'Pic and Video || Pic and Video', 'Photos and videos || 写真・動画'],
    ['14 || 14', 'Ref || Ref', 'References || 参考資料']
  ]) +
  P('15.3 Monitor and sort the portfolio || 15.3 ポートフォリオの把握と並べ替え', [
    'Open Projects → <b>Overview</b>. The <b>Projects by schedule health</b> bar counts projects by plan health; select a colour or legend entry to filter, and select it again to clear. || Projects → <b>Overview</b>を開きます。<b>Projects by schedule health</b>のバーは計画の健全性別に件数を示します。色または凡例を選ぶと絞り込み、もう一度選ぶと解除します。',
    'Use the attention chips such as <b>Overdue tasks, Blocked tasks, Waiting for PM, No update 7d+ and Forecast past target</b>, together with search, the PM and team filters, <b>Mine</b> or <b>Show closed projects</b>. || <b>Overdue tasks、Blocked tasks、Waiting for PM、No update 7d+、Forecast past target</b>などの注意チップを、検索、PM・チームの絞り込み、<b>Mine</b>、<b>Show closed projects</b>と組み合わせて使います。',
    'Choose a field in <b>Sort projects by</b>, such as Project No., Health, Target or Progress, then ascending or descending. The sort is remembered for your next visit. || <b>Sort projects by</b>でProject No.、Health、Target、Progressなどを選び、昇順・降順を選びます。並べ替えは次回も保持されます。',
    'Read Progress beside the value planned for today. A project without a plan shows the typed value with a typed label. || Progressは本日の計画値（planned today）と並べて確認します。計画のないプロジェクトは手入力値をtypedラベル付きで表示します。',
    'Change a project stage from its row to any other stage. Close a project from any stage with <b>⋯ → Close the project</b>, entering the date the customer took delivery; the dialog shows how many tasks are not done before you confirm. || プロジェクトのステージは行から任意のステージに変更できます。完了はどのステージからでも <b>⋯ → プロジェクトを完了する</b> で行い、顧客の受領日を入力します。確定前に未完了のタスク数が表示されます。'
  ], 'Projects that need attention come first, and every screen calculates health and progress with the same rule. || 注意が必要なプロジェクトが先に表示され、すべての画面で同じ規則により健全性と進捗が計算されます。',
    'Project progress is weighted by the working days of the planned tasks. Master Plan rows are a time frame, so they are left out of progress, health, overdue and blocked counts unless the plan has nothing else. || プロジェクト進捗は計画タスクの稼働日数で重み付けされます。Master Plan行は期間の枠であり、計画にそれ以外の行がない場合を除き、進捗・健全性・期限超過・ブロックの集計に含めません。') +
  P('15.4 Use the timeline and find work across projects || 15.4 タイムライン表示とプロジェクト横断のタスク検索', [
    'In Overview, choose the <b>Timeline</b> view. Each project is one bar across its plan, with its target delivery, using the same filters and sort as the list. || Overviewで<b>Timeline</b>表示を選びます。各プロジェクトは計画期間の1本のバーと目標納期で表示され、一覧と同じ絞り込み・並べ替えが適用されます。',
    'Choose <b>Month / Quarter / Half-year / Year</b> and move the range with <b>Earlier / Later / Today</b>. Select <b>Full screen</b> to give the timeline the whole screen; press Esc or <b>Exit full screen</b> to return. || <b>Month / Quarter / Half-year / Year</b>を選び、<b>Earlier / Later / Today</b>で期間を移動します。<b>全画面表示</b>でタイムラインを画面全体に表示し、Escまたは<b>全画面を終了</b>で戻ります。',
    'Select the arrow before a project to show its tasks, or <b>Expand projects</b> to open the first 20 projects in the view. || プロジェクト前の矢印でタスクを表示するか、<b>Expand projects</b>で表示中の先頭20件を展開します。',
    'Type a task or person in <b>Find a task or person in these projects</b> and select <b>Find tasks</b>. Only the matching projects remain, showing the matching tasks with their parents. Select <b>Clear search</b> to return. || <b>Find a task or person in these projects</b>にタスク名または担当者名を入力し、<b>Find tasks</b>を選びます。該当するプロジェクトだけが残り、一致したタスクと親タスクが表示されます。<b>Clear search</b>で元に戻ります。',
    'Select a project or task name to open the <b>Plan</b> tab at that task. || プロジェクト名またはタスク名を選ぶと、そのタスクの位置で<b>Plan</b>タブが開きます。'
  ], 'You can find one person’s or one topic’s work across every project from a single page. || 1つの画面から、担当者やテーマごとの作業を全プロジェクト横断で探せます。',
    'The search covers only projects in your scope, shows up to 300 tasks at a time, and includes closed projects when Show closed projects is selected. || 検索対象は権限範囲内のプロジェクトのみで、一度に最大300件まで表示します。Show closed projectsを選ぶと完了済みプロジェクトも含みます。') +
  P('15.5 Withdraw a mistaken upload || 15.5 誤ってアップロードした書類の取り下げ', [
    'Open the project’s <b>Documents</b> and find the file uploaded by mistake. || プロジェクトの<b>Documents</b>を開き、誤ってアップロードしたファイルを探します。',
    'Select <b>Withdraw</b>. It appears only to users who may edit the project and are the uploader, the project manager, an Engineering Manager or an Admin, and only for documents that signing does not use. || <b>Withdraw</b>を選びます。プロジェクトの編集権限を持ち、かつアップロードした本人、プロジェクトのPM、Engineering Manager、Adminのいずれかである場合にのみ表示され、署名で使われていない書類だけが対象です。',
    'Enter the reason and confirm with <b>Withdraw</b>. || 取り下げ理由を入力し、<b>Withdraw</b>で確定します。',
    'Check that the file has left the list, then upload the correct file. || ファイルが一覧から外れたことを確認し、正しいファイルをアップロードします。'
  ], 'The mistaken file is no longer listed, and the Audit Log records who withdrew it and why. || 誤ったファイルは一覧に表示されず、取り下げた人と理由が監査ログに記録されます。',
    'Withdrawing does not delete the file: the file and its record are kept as evidence. A document used in signing or as a signed scan cannot be withdrawn. || 取り下げてもファイルは削除されず、ファイルと記録は証跡として残ります。署名で使用中、または署名済みスキャンとして使われた書類は取り下げできません。') +
  P('15.6 Check project cost: hardware and people (Leaders and above) || 15.6 プロジェクトコストの確認：ハードウェアと人員（リーダー以上）', [
    'Open Projects → the <b>Cost</b> tab. The tab is shown to Leaders, managers, Management and Admins only. || Projects → <b>コスト</b>タブを開きます。このタブはリーダー、マネージャー、Management、Adminにのみ表示されます。',
    'Read the totals bars: <b>Hardware</b> and <b>Outsource</b> show requested / budget, and the <b>Labor by discipline</b> bar shows planned man-days / budget for all labor and for <b>Electrical, Mechanical, Software and Installation</b>. Select a discipline to make the table’s People columns show it alone. The totals cover every project that passes the filters. || 上部の合計バーを確認します。<b>ハードウェア</b>と<b>外注</b>は「依頼済み / 予算」、<b>分野別の労務費</b>バーは労務費合計と<b>電気・機械・ソフトウェア・据付</b>それぞれの「計画人日 / 予算」です。分野を選ぶと表の人員列がその分野だけになります。合計はフィルター後の全プロジェクトが対象です。',
    'Select the <b>Over budget</b> or <b>Near budget</b> chip (90% used or more) to list only the projects to chase, or type a project number, customer or PM in the search box. || <b>予算超過</b>または<b>予算間近</b>（90%以上使用）のチップを選ぶと対応が必要な案件だけが表示されます。検索欄に案件番号、顧客、PMを入力することもできます。',
    'In each row a blue bar is within budget, amber is near it and red is over it. The mark on the People bar is the man-days the plan puts on or before today. Select a column heading to sort. || 各行のバーは青が予算内、黄が間近、赤が超過です。人員のバー上の印は、計画上本日までの人日です。列見出しを選ぶと並べ替えできます。',
    'Select a project number to open its breakdown: hardware and outsource by module with the purchase requests, labor by discipline as budget against plan (budget, planned, to date, left), and man-days by the top rows of the plan. || 案件番号を選ぶと内訳が開きます。モジュール別のハードウェア・外注と購入依頼、分野別の労務費（予算・計画・本日まで・残り）、計画のトップ行別の人日を確認できます。',
    'Select <b>Open plan</b> to change that project’s plan, or <b>Close</b> to return to the same list. || <b>計画を開く</b>でその案件の計画を修正するか、<b>閉じる</b>で元の一覧に戻ります。'
  ], 'You can see which projects are over or near their hardware budget or man-days without opening them one by one. || 案件を1つずつ開かずに、ハードウェア予算や人日を超過・間近の案件を把握できます。',
    'Budgets come from the project’s Estimate cost (hardware is categories 01-05, outsource is category 07). Requested comes from the live purchase requests, and Ordered is what the ERP has a PO for, at the request’s approximate price. Man-days to date are the plan’s figure, because actual hours are not recorded yet. Each discipline’s labor budget is the internal labor of the Estimate cost; plan man-days follow the department of each row’s PIC (IoT, Application and System count as Software), rows under an installation heading are Installation, and rows with no PIC are Unassigned. People cost in money is man-days times that discipline’s rate in the Estimate cost. Everyone who sees this tab (Leaders and above) sees every figure, people cost in money included. Every figure is an internal cost; there are no selling prices. || 予算は案件の見積原価から取得します（ハードウェアはカテゴリ01〜05、外注はカテゴリ07）。依頼済みは有効な購入依頼から、発注済みはERPでPOが発行された明細を依頼時の概算価格で計算します。本日までの人日は、実績時間が未記録のため計画値です。各分野の労務費予算は見積原価の社内工数で、計画人日は各行の担当者の部署で振り分けます（IoT・Application・SystemはSoftware）。据付の見出し配下の行はInstallation、担当者のいない行は未割当です。人件費の金額は人日にその分野の見積原価の単価を掛けたものです。このタブを見られる人（リーダー以上）は、人件費の金額を含むすべての数値を確認できます。すべて社内原価であり、販売価格は含みません。'))

C('schedule', 'Project plan and baselines || プロジェクト計画（Plan）とBaseline', 'Projects → Plan || Projects → Plan', 'PM / planners / assigned members || PM・計画担当・担当メンバー',
  P('16.1 Plan work and save a baseline || 16.1 工程作成と基準計画の保存', [
    'Open Projects → the <b>Plan</b> tab and find the project by number, name or customer. The plan shows as a Gantt with a plan summary. || Projects → <b>Plan</b>タブを開き、番号・名称・顧客でプロジェクトを探します。計画はガントチャートと計画概要で表示されます。',
    'Planners (the project manager, an Engineering Manager or an Admin) use Add schedule row to enter title, Phase/Task type, parent, visibility, PIC, start date, working-day duration and effort. || 計画担当はAdd schedule rowで名称、Phase・Task、親業務、公開範囲、PIC、開始日、稼働日数、工数を入力します。',
    'Select a task on the Gantt to open its details panel. Check the calculated finish and relationships and read <b>History</b>; only planners can change dates. || ガント上のタスクを選ぶと詳細パネルが開きます。計算された終了日と関係を確認し、<b>History</b>を読みます。日付を変更できるのは計画担当だけです。',
    'Use Create baseline for the reference plan with a name and reason. Explain plan changes when saving later baselines. || Create baselineで基準計画に名称・理由を付けます。次のBaselineを作る場合は変更理由を説明します。',
    'Use the quick filters <b>Late / Blocked / Waiting for the PM / My tasks</b> to compare the plan and forecast finish against baseline, and address delays with owners. || クイックフィルター<b>Late / Blocked / Waiting for the PM / My tasks</b>で計画・完了予測をBaselineと比較し、遅延を担当者と調整します。'
  ], 'Tasks have owners and a usable reference baseline. || 業務担当と比較用Baselineが揃います。',
    'Tasks from Resource Plan/Punchlist retain their governed plan-approval workflow. The legacy schedule is not a bypass. || Resource Plan・PunchlistのTaskは専用の計画承認手順に従います。旧工程表から承認手順を回避することはできません。') +
  P('16.2 Review requests for additional days || 16.2 延長日数の申請を審査', [
    'Find requests waiting for you in Projects → Overview under <b>Day requests waiting for your answer</b>, or in the plan with the <b>Waiting for the PM</b> filter. || 自分宛ての申請はProjects → Overviewの<b>Day requests waiting for your answer</b>、または計画の<b>Waiting for the PM</b>フィルターで確認します。',
    'Select <b>Review request</b> to open the plan at that task, and read the requested days and reason. || <b>Review request</b>でそのタスクの計画を開き、希望日数と理由を確認します。',
    'Consider impact on delivery and dependent work before accepting or rejecting. || 納期と関連業務への影響を確認して承認・却下を判断します。',
    'Record the decision and explanation, then verify the updated schedule dates. || 判定と説明を保存し、調整後の日付を確認します。',
    'For a governed task with a proposed plan awaiting approval, use its Resource Plan workflow. || 承認待ちの計画提案があるTaskはResource Planの専用手順で処理します。'
  ], 'The request has a decision and the dates match the approved outcome. || 申請結果と承認された日付が一致します。',
    'The project manager can answer, and so can anyone holding the Engineering Manager or Admin role, including as an additional role. || 回答できるのはプロジェクトのPMと、追加ロールを含めEngineering ManagerまたはAdminのロールを持つ人です。') +
  P('16.3 Update progress from the plan || 16.3 計画から進捗を更新', [
    'Select a task in the Plan tab, then <b>Update progress</b>. || Planタブでタスクを選び、<b>Update progress</b>を選びます。',
    'Use the 0 / 25 / 50 / 75 / 100 buttons, or enter status, actual start and finish, forecast finish and notes. || 0 / 25 / 50 / 75 / 100のボタンを使うか、状態、実績開始・終了、完了予測、メモを入力します。',
    'For a blocked task choose Blocked and write what is blocking it. Done needs 100% and both actual dates. || 止まっているタスクはBlockedを選び、原因を記入します。Doneには100%と実績日2つが必要です。',
    'Check the Gantt bar and History after saving. || 保存後にガントのバーとHistoryを確認します。'
  ], 'Progress matches in the plan, My Work and the portfolio. || 計画、My Work、ポートフォリオの進捗が一致します。',
    'The task’s PIC, the project manager or an Admin can update progress. On a task managed by Resource Plan, only its assignee can, after acknowledging it. || 進捗を更新できるのはタスクのPIC、プロジェクトのPM、Adminです。Resource Plan管理のタスクは、担当者が受諾した後に本人だけが更新できます。'))

C('resources', 'Resource Plan and Project Timeline || Resource PlanとProject Timeline', 'Planning → Resource Plan / Project Timeline || Planning → Resource Plan / Project Timeline', 'Planners / team leads / PM || 計画担当・チームリーダー・PM',
  P('17.1 Check team capacity || 17.1 人員の対応可能量を確認', [
    'Open Resource Plan: it opens on <b>Team workload</b>, busiest people first. Use search, department and the week arrows. || Resource Planを開くと<b>チームの負荷</b>が負荷の高い人から表示されます。検索、部署、週の矢印を使います。',
    'Click <b>Over capacity / Has overdue work / Missing effort</b> to see only the people who need a decision; click again to clear. || <b>能力超過・期限超過あり・工数未設定</b>を押すと判断が必要な人だけを表示し、もう一度押すと解除します。',
    'Click a name to open that person’s open work, soonest due first. Click a reference to open its source. Estimate work is listed by section (for example EST-xxx · 02 Electrical) for its responsible and support engineer; a section’s own engineer can enter its MD with <b>Plan effort</b>. Inquiry tasks still awaiting approval are marked <b>Awaiting approval</b> and count as load too. || 名前を押すとその人の未完了作業が期限順に表示されます。参照番号で元画面を開きます。見積作業はセクション単位（例：EST-xxx · 02 Electrical）で担当者とサポートに表示され、セクションの担当者は<b>Plan effort</b>で自分で人日を入力できます。承認待ちのInquiryタスクには<b>承認待ち</b>と表示され、負荷にも数えます。',
    'Switch to <b>Gantt</b> to see overlapping work as bars. In a person’s panel, use the ↑↓ arrows to set their work order; each item shows the date it would be done in that order, and work that would finish late turns red. The person or an Admin/EM/PM can reorder; plan dates do not change. || <b>ガント</b>に切り替えると重なる作業をバーで確認できます。各人のパネルで↑↓を押して作業順を決めると、その順番での完了見込み日が表示され、期限を超える作業は赤になります。並べ替えは本人またはAdmin/EM/PMが行え、計画日は変わりません。',
    'Anyone without a saved <b>Weekly capacity</b> works 5 days a week. Authorized users click the capacity cell to save less for part-time work or long leave. || <b>Weekly capacity</b>未設定の人は週5日稼働とみなします。権限者は稼働欄を押し、短時間勤務や長期休暇の人に少ない値を保存します。',
    'Export the filtered plan as CSV and verify the exported row count. || 絞り込んだ計画をCSV出力し、件数を確認します。'
  ], 'Each week’s load is compared with capacity; work without effort is counted separately as Missing effort. || 週ごとの負荷を稼働と比較し、工数のない作業は工数未設定として別に数えます。',
    'Man-days measure labor; duration measures elapsed working days. Calculations use Monday–Friday and company holidays. Personal leave is not automatically deducted. Plan tasks without a PIC count towards nobody; see them under the “without a PIC” button. || 人日は労働量、期間は稼働日の長さです。月～金と会社休日を使って計算し、個人休暇は自動控除されません。PICのない計画タスクは誰の負荷にもならず、「担当者未設定」ボタンで確認できます。') +
  P('17.2 Create a task and submit its plan || 17.2 Task作成と計画承認申請', [
    'Open Resource Plan → Tasks → create, then select an accessible Inquiry or Project. || Resource Plan → Tasksで新規作成し、アクセス可能なInquiryまたはProjectを選びます。',
    'Enter title, expected output, priority, one assignee, start, working-day duration and effort in MD. || 名称、成果物、優先度、担当者1人、開始日、稼働日数、MD工数を入力します。',
    'Read before/after Workload. Adjust person, dates or effort if capacity is exceeded. || 変更前・後のWorkloadを確認し、過負荷なら担当、日付、工数を調整します。',
    'Submit for approval. An authorized planner checks impact and approves or returns it for changes. || 承認申請し、権限のある計画担当が影響を確認して承認または差し戻します。',
    'Overload or incomplete calculation requires the approver’s override reason when supported. After approval, wait for assignee acceptance. || 過負荷または計算情報不足を許容する場合は承認者のoverride理由が必要です。承認後に担当者の受諾を待ちます。'
  ], 'The approved plan is committed and appears in the assignee’s Task inbox. || 承認計画が確定負荷になり、担当者のTask inboxに表示されます。',
    'Unapproved proposals do not increase committed workload. Approving the first child task of an inquiry switches effort counting to tasks; break down the remaining work completely. || 未承認提案は確定負荷に加算されません。Inquiryの最初の子Task承認後はTask単位の工数集計に切り替わるため、残作業も漏れなく分解します。') +
  P('17.3 Review the project timeline || 17.3 プロジェクト全体の日程を見る', [
    'Open Project Timeline (the same view as Projects → Overview → Timeline) and set filters and the period. || Project Timeline（Projects → Overview → Timelineと同じ表示）を開き、絞り込みと期間を設定します。',
    'Review each project’s planned range, target delivery, progress and forecast-past-plan bar. || 各プロジェクトの計画期間、目標納期、進捗、計画超過見込みのバーを確認します。',
    'Expand projects, or find tasks and people across projects as in 15.4. || 15.4の手順でプロジェクトを展開するか、プロジェクト横断でタスク・担当者を検索します。',
    'Select a project or task to open the Plan tab at that task, and change the plan only through actions your role permits. || プロジェクトまたはタスクを選んでPlanタブを開き、自分の権限で許可された操作から計画を変更します。'
  ], 'Staffing and delivery decisions refer to the same project plan. || 人員配置と納期の判断が同じプロジェクト計画に基づきます。'))

C('my-work', 'My Work and Team Activity: accept, report and review scores || My WorkとTeam Activity：受諾・報告・スコア確認', 'My Work → Task inbox / Project schedule tasks · Team Activity || My Work → Task inbox / Project schedule tasks・Team Activity', 'Assigned members / team leaders || 担当メンバー・チームリーダー',
  P('18.1 Accept and execute a task || 18.1 Taskを受諾して実行', [
    'New assignments appear at the top of My Work. Select <b>Review assignment</b> to read the scope and approved plan. || 新しい割当はMy Workの上部に表示されます。<b>Review assignment</b>で範囲と承認計画を確認します。',
    'When ready, select <b>Acknowledge</b> on the assignment, or <b>Acknowledge all</b> for the whole group, using your own account. || 対応可能なら、本人のアカウントで割当の<b>Acknowledge</b>、またはグループ全体の<b>Acknowledge all</b>を選びます。',
    'Update status, progress, actual start/finish and notes to match real work. Acknowledged inquiry estimate work is updated under <b>Inquiry estimate work</b>. || 実際の作業に合わせて状態、進捗、実績開始・終了、メモを更新します。受諾済みの引合い見積作業は<b>Inquiry estimate work</b>で更新します。',
    'Use Blocked with an explanation when waiting on an obstacle. On completion, set Done and describe the deliverable for verification. || 障害で止まる場合はBlockedと理由を記録します。完了時はDoneにし、検収対象の成果を記載します。',
    'Wait for the planner to verify, record acceptance notes and close the task. || 計画担当による検収、確認メモ、クローズを待ちます。'
  ], 'Done means work finished awaiting verification; Closed means verified and closed. || Doneは作業完了・検収待ち、Closedは検収済み・完了です。') +
  P('18.2 Propose a replacement plan || 18.2 計画変更を提案', [
    'Open your task’s replan action and enter proposed start, duration, effort and reason. || 自分のTaskで計画変更を選び、開始日、期間、工数、理由を入力します。',
    'Review calculated workload and submit the proposal. || 算出負荷を確認して提案を提出します。',
    'Continue using the committed plan while awaiting approval; check the approval or return result. || 承認待ちは既存の確定計画を使い、承認・差し戻し結果を確認します。',
    'Accept the new plan again after approval. || 新計画の承認後に再度受諾します。'
  ], 'The plan changes only after approval and the assignee acknowledges the new version. || 承認後にだけ計画が変わり、担当者が新版を再確認します。') +
  P('18.3 Update legacy project schedule tasks || 18.3 既存の工程表業務を更新', [
    'Choose Project schedule tasks → My tasks; prioritize urgent and outstanding groups. The sort you choose is remembered. || Project schedule tasks → My tasksで緊急・未完業務から確認します。選んだ並べ替えは保持されます。',
    'Select 0 / 25 / 50 / 75 / 100 on a card to update at once, or open the row to edit status, actual dates, forecast finish and notes. A card never reported on shows <b>No progress reported yet</b>. || カードの0 / 25 / 50 / 75 / 100ですぐに更新するか、行を開いて状態、実績日、完了予測、メモを編集します。一度も報告していないカードには<b>No progress reported yet</b>と表示されます。',
    'Use Add my task for a personal subtask only on a task with a single PIC; for a task shared by several PICs, ask the PM to split the row in the plan. Use Request more days for a duration extension. || 個人子タスクのAdd my taskはPICが1人のタスクでのみ使えます。複数PICのタスクはPMに計画上の行分割を依頼します。延長はRequest more daysを使います。',
    'Open <b>My work order</b> and use the ↑↓ arrows to put your work in the order you will do it. Each item shows the date it would be done in that order, and work that would finish late turns red; use <b>Request more days</b> on it to ask the PM. || <b>自分の作業順</b>を開き、↑↓で実際に進める順に並べます。各作業にその順番での完了見込み日が表示され、期限を超える作業は赤になります。その作業の<b>Request more days</b>でPMに延長を依頼します。',
    'Read My updates for history and request outcomes. || My updatesで履歴と申請結果を確認します。'
  ], 'My Work and Project Schedule show consistent progress for the same work. || 同じ業務のMy WorkとProject Scheduleの進捗が一致します。',
    'Task inbox, legacy schedule tasks and site-visit assignments have different acceptance/replan workflows. Use the action for that work type. || Task inbox、旧工程表業務、現地訪問割当は受諾・計画変更手順が異なります。業務種類に合った操作を使います。') +
  P('18.4 Delete an incorrectly created personal subtask || 18.4 誤登録した個人子タスクを削除', [
    'Open the personal subtask you created in Project schedule tasks and verify its parent and title. || Project schedule tasksで自分が作成した個人子タスクを開き、親業務と名称を確認します。',
    'Use Delete only where the screen allows deletion of your own subtask; read the confirmation and confirm the correct item. || 自分の子タスクに削除が許可されている場合のみDeleteを使い、確認内容と対象を照合して実行します。',
    'Recheck My tasks and its parent schedule. Governed or shared tasks follow their own permitted workflow. || My tasksと親工程を確認します。承認管理対象・共有Taskにはそれぞれの手順を使います。'
  ], 'Only the intended personal subtask is removed. || 対象の個人子タスクだけが削除されています。') +
  P('18.5 Report progress and review my score || 18.5 進捗を報告し自分のスコアを確認', [
    'Open Team Activity from Organisation or the button in My Work, then choose My activity. || OrganisationメニューまたはMy WorkのボタンからTeam Activityを開き、My activityを選択します。',
    'Choose a month and date. Review On time, Late, Missing, Pending or Exempt status, activity and the selected KPI-cycle score. || 月と日付を選び、On time、Late、Missing、Pending、Exemptの状態、操作履歴、選択したKPI期間のスコアを確認します。',
    'Under Reporting commitments, choose Report progress. Enter results, the next step and expected date, plus evidence or a blocker and follow-up plan, then save today’s report. || Reporting commitmentsでReport progressを選び、成果、次の対応と予定日、根拠または障害と対応計画を入力して本日の報告を保存します。',
    'Use Open source work to change the task progress percentage. Add clarification when an explanation must be retained with the review cycle. || Taskの進捗率を変更する場合はOpen source workを使い、評価期間に説明を残す場合はAdd clarificationを使います。'
  ], 'The daily report appears as evidence on the selected date and your available cycle score is visible. || 日次報告が選択日の根拠として表示され、閲覧可能な期間スコアを確認できます。',
    'The system measures activity inside the app, not login counts. Daily reporting does not change the source task’s progress percentage. || システムはアプリ内の操作を記録し、ログイン回数を採点しません。日次報告では元Taskの進捗率は変わりません。') +
  P('18.6 Monitor team activity and reporting status || 18.6 チームの利用状況と報告状態を確認', [
    'Open Team Activity and select a date, project or department, or find a member within your authorized scope. || Team Activityを開き、権限範囲内で日付、プロジェクト、部署を選ぶかメンバーを検索します。',
    'Use Active today, Updated work, Visited no update, No activity yet and Updates overdue to filter people who need follow-up. Review latest activity, sessions, updated tasks and reporting coverage. || Active today、Updated work、Visited no update、No activity yet、Updates overdueで要確認者を絞り込み、最終利用、利用回数、更新業務、報告網羅率を確認します。',
    'Choose a KPI cycle and select a member to inspect the calendar, activity, evidence, commitments and score. Project access shows only activity for that project. || KPI期間を選んでメンバーを開き、カレンダー、操作履歴、根拠、報告対象業務、スコアを確認します。プロジェクト権限ではそのプロジェクトの活動だけが表示されます。',
    'An authorized reviewer can exempt the selected day with a reason, or review 15 quality points using clarity, next steps and actual evidence. || Review権限のあるリーダーは、理由付きで選択日を対象外にするか、明確さ、次の対応、実際の根拠から品質15点を評価します。'
  ], 'Filters identify missing reports, and exemptions or quality scores retain reasons and evidence. || 未報告者を絞り込め、対象外設定または品質評価に理由と根拠が残ります。') +
  P('18.7 Configure reporting commitments and KPI cycles || 18.7 報告対象業務とKPI期間を設定', [
    'A manager with Manage access opens a member and chooses Add reporting commitment. Select assigned work, start and end dates, weekdays and the Bangkok deadline, then save before reporting begins. || Manage権限のあるリーダーがメンバーを開いてAdd reporting commitmentを選び、担当業務、開始日、終了日、曜日、バンコク時間の締切を設定して開始前に保存します。',
    'When reporting is no longer required, use Stop future reports, enter a reason and verify the effective stop date. || 報告が不要になった場合はStop future reportsを使い、理由を入力して終了日を確認します。',
    'A user with Configure access opens Configure KPI cycle to create a cycle with its name, start, end and review due dates, or selects an unpublished future cycle. || Configure権限のあるユーザーはConfigure KPI cycleを開き、名称、開始日、終了日、評価期限を設定して期間を作成するか、未確定の将来期間を選びます。',
    'Choose Trial for no KPI impact or Active for a 10% weight, then publish the selected-cycle policy before it starts because published rules cannot be changed retroactively. || KPIに影響しないTrialまたは比重10%のActiveを選び、確定後は遡及変更できないため開始前に選択期間のルールを確定します。'
  ], 'Reporting commitments are scheduled in advance and the KPI cycle shows the correct mode and dates. || 報告対象業務が事前設定され、KPI期間に正しいモードと日付が表示されます。',
    'A score requires at least 10 assessed days. When data is insufficient, the existing KPI keeps its full weight. || スコアには最低10日の評価対象日が必要です。データ不足の場合は従来KPIを100%使用します。'))

C('punchlist', 'Punchlist: customer issue batches through to closed || Punchlist：顧客の課題票を完了まで', 'Projects → Punchlist · customer issues || Projects → Punchlist・顧客課題', 'PM / Lead / issue PICs || PM・リーダー・課題担当',
  P('19.1 Record a customer issue batch || 19.1 顧客の課題票を記録する', [
    'Press <b>New issue batch</b>. Pick the project (closed ones too), or press <b>Not in the system</b> and type the project and customer. Add the day the customer reported and who reported it. || <b>課題票を作成</b>を押します。案件を選ぶ（完了案件も可）か、<b>システム外</b>を押して案件名と顧客を入力します。報告日と報告者を入れます。',
    'Type one line per issue: category (Problem / Requirement), function, description, PIC, start / end and hours (8 h = 1 man-day). Rows copied from Excel can be pasted; paste a screenshot (Ctrl+V) into a line to attach it. || 1行に1件ずつ入力します：区分（Problem / Requirement）・機能・内容・担当者・開始/終了・時間（8時間=1人日）。Excelからコピーした行を貼り付けられ、行にスクリーンショットを貼り付け（Ctrl+V）ると添付されます。',
    'Check the PICs\' load for that week in the side panel, then press <b>Save batch</b>. It gets a number IS-yearmonth-sequence. || 横のパネルで担当者のその週の負荷を確認し、<b>票を保存</b>を押します。IS-年月-連番 が付きます。',
    'Problems start at once; a Requirement typed by an engineer waits for the PM / Lead to approve it. || Problemはすぐ着手できます。エンジニアが入力したRequirementはPM/リーダーの承認待ちになります。'
  ], 'The batch has an IS- number and its issues show in the PICs\' My Work, the team\'s load and the project\'s Gantt, without delaying the project plan. || 票にIS-番号が付き、課題は担当者のマイワーク・チームの負荷・案件のガントに表示され、案件計画は遅延扱いになりません。')
  + P('19.2 Start, close and report to the customer || 19.2 着手・完了と顧客への報告', [
    'The PIC presses <b>Start</b> on the issue in My Work or in the batch. || 担当者がマイワークまたは票の課題で<b>着手</b>を押します。',
    'When it is fixed, press <b>Close issue</b> and enter the actual finish date, the hours actually spent and the fix. || 修正後に<b>完了にする</b>を押し、実際の完了日・実績時間・対応内容を入力します。',
    'An issue that will not be done is closed with <b>Cancel issue</b> or <b>Reject</b> and a reason. A batch closes itself once every issue is done, cancelled or rejected. || 対応しない課題は理由を添えて<b>課題を取消</b>または<b>却下</b>にします。全件が完了・取消・却下になると票は自動で完了します。',
    'Select batches of one project and press <b>Export Excel</b> for the Issues Table file to send the customer. || 同じ案件の票を選んで<b>Excel出力</b>を押すと、顧客に送るIssues Tableのファイルができます。'
  ], 'Every closed issue has its actual date, hours and fix. || 完了した課題すべてに実績日・時間・対応内容があります。',
    'Issues recorded one at a time the old way can still be opened under Team overview → Tasks and in My Work. System, equipment, data and internal coordination problems go to the Support Center. || 従来の1件ずつの課題は「チームの仕事一覧 → タスク」とマイワークで引き続き開けます。システム・機器・データ・社内調整の問題はSupport Centerで報告します。'))

C('procurement', 'BOM: bills of materials inside Purchase Requisition || BOM：Purchase Requisition内の部品表', 'Purchase Requisition → Bill of Materials tab || Purchase Requisition → 部品表 (BOM) タブ', 'Purchasing / PM / material controllers || 購買・PM・資材管理',
  P('20.1 Open the BOMs and read their status || 20.1 BOMを開いて状態を見る', [
    'Open Purchase Requisition and press the <b>Bill of Materials</b> tab. The procurement menu now holds only Purchase Requisition and Approvals. || Purchase Requisitionを開き<b>部品表 (BOM)</b>タブを押します。購買メニューはPurchase RequisitionとApprovalsだけになりました。',
    'The summary bar counts the BOMs in each status; press a status to filter, and again to clear. || 上部の集計バーは状態ごとのBOM件数を示します。状態を押すと絞り込み、もう一度押すと解除します。',
    'Press a BOM number to open it and check quantities, budget, what has been requested and what is still to buy (in THB). Filter by module or section, and press <b>Download Excel</b>. On a released BOM, tick the lines to buy and press <b>Create PR from selected lines</b>. A BOM’s revision starts at R0, like an estimate’s. The <b>Project Units</b> panel shows each Unit’s and each discipline’s budget, requested, ordered (estimated) and remaining, with the lines still waiting to be ordered and the earliest date one is needed by (red once it has passed). || BOM番号を押して開き、数量・予算・申請済み額・未購入額（THB）を確認します。モジュールや区分で絞り込み、<b>Excelをダウンロード</b>できます。リリース済みBOMでは購入する明細にチェックを入れ、<b>選択した明細でPRを作成</b>を押します。BOMのリビジョンは見積と同じくR0から始まります。<b>案件のUnit</b>パネルには、UnitごとおよびDisciplineごとの予算、申請額、発注済み額（概算）、残額と、発注待ちの明細数、最も早い必要日（期限を過ぎると赤字）が表示されます。'
  ], 'You see the project’s BOMs and which revision is Released and ready for purchasing. || ProjectのBOMと、Released済みで購買に使える版が分かります。') +
  P('20.2 Generate and release a BOM || 20.2 BOMの生成とRelease', [
    'Open Purchase Requisition → <b>Bill of Materials</b> tab → Generate BOM and select a project with an approved/locked estimate. || Purchase Requisition → <b>部品表 (BOM)</b>タブ → Generate BOMで承認済み・Locked見積を持つProjectを選びます。',
    'Verify estimate number/revision and generate the BOM. Material lines (categories 01-05) and outsourced work (category 07 Outsource) enter the BOM so they can be requested on a PR; our own labor, travel, accommodation and other costs do not. || 見積番号・版を確認してBOMを生成します。BOMには資材行（区分01-05）と外注作業（区分07 Outsource）が入り、PRで申請できます。自社の労務、旅費、宿泊費、その他の費用は入りません。',
    'Open View and inspect modules, items, quantities, reference budgets, stock and shortages. || ViewでModule、項目、数量、参照予算、在庫、不足を確認します。',
    'An authorized user selects Release once complete, with any required note. A BOM at or over the review threshold (THB 100,000 to start with) cannot be released by the person who generated it: another approver releases it. || 完全性確認後、権限者が必要メモを付けてReleaseします。確認基準額（初期値100,000バーツ）以上のBOMは作成者自身ではReleaseできず、別の承認者がReleaseします。',
    'Use the released BOM as the source for PR and MIR. || Released BOMをPRとMIRの元データに使います。'
  ], 'The BOM is Released and its revision is frozen for purchase/issue work. || BOMがReleasedになり、購買・出庫用の版が固定されます。') +
  P('20.3 Reserve stock for a project || 20.3 プロジェクト用に在庫を引当', [
    'Open the BOM and compare Available stock with Remaining demand. || BOMで使用可能在庫と残需要を比較します。',
    'Use Reserve stock and enter an allowed quantity and required-use date. || Reserve stockで引当可能範囲の数量と使用予定日を入力します。',
    'Save and check changed Reserved, Available and Shortage values. || 保存後にReserved、Available、Shortageを確認します。',
    'If reserved material is no longer needed, coordinate with the material controller and use the supported reservation action. || 引当品が不要になった場合は資材管理者と調整し、対応する引当操作を使います。'
  ], 'The quantity is reserved for the project and excluded from stock freely available to other work. || 対象Projectに引当され、他案件の自由使用可能数量から除かれます。',
    'Reservation is not physical issue. MIR and Issue are required to record material leaving stock. || 引当は実出庫ではありません。持出記録にはMIRとIssue工程が必要です。'))

C('pr', 'Purchase Requisition: request, approve and send to the ERP || Purchase Requisition：購買申請・承認・ERP送信', 'Purchase Requisition || Purchase Requisition', 'Requesters (engineers) / department heads / final approver || 申請者（エンジニア）・部門長・最終承認者',
  P('21.1 Create a PR from a released BOM || 21.1 Released BOMからPRを作成', [
    'Open Purchase Requisition → <b>New PR</b> and select the project’s <b>Released BOM</b>. If the project splits a module’s budget into <b>Units</b> by drawing (added in the <b>Project Units</b> panel of the BOM), pick the Unit this PR buys for; the sheet shows the Unit’s budget, what was requested and what is left. || Purchase Requisition → <b>PRを作成</b>でProjectの<b>Released BOM</b>を選びます。ProjectがModule予算を図面ごとの<b>Unit</b>に分けている場合（BOM画面の<b>案件のUnit</b>パネルで追加）、このPRの対象Unitを選びます。Unitの予算、申請済み額、残額が表示されます。',
    'Set priority, required date and purpose, then check the <b>ERP department</b> preselected from your own department; change it if it is wrong. || 優先度、必要日、目的を設定し、自分の部門から選ばれた<b>ERP部門</b>を確認します。違う場合は変更します。',
    'The table starts with one empty row (or the lines ticked on the BOM). Type what you will really buy (part number, description, brand, quantity, unit), enter an approximate price and choose the module that pays. Prices here only check the budget; Purchasing finds the real price in the ERP. Add a row with <b>+</b> at the end of a row (an empty row under it) or <b>Add row</b> on the table’s last line. || 表は空の行1行（またはBOMで選んだ明細）から始まります。実際に購入する品（品番、品名、メーカー、数量、単位）を入力し、概算単価を入れて予算を使うModuleを選びます。単価は予算確認用で、実際の価格は購買がERPで決めます。行は行末の<b>＋</b>（その下に空の行）または表の最終行の<b>行を追加</b>で追加できます。',
    'The estimate’s items stay hidden until you press <b>Estimate items</b>; they are for reference. To buy one, press <b>Use</b>, or <b>Use all still to buy</b>, then type what you really buy over it (the <b>Back to estimate item</b> button at the end of the row undoes it). Remove a row you will not buy with the bin button. || 見積の明細は最初は非表示で、<b>見積の明細</b>を押すと表示されます。参考用です。購入する明細は<b>使う</b>、または<b>未購入をすべて使う</b>を押し、実際に購入する品を上書きします（行末の<b>見積品目に戻す</b>ボタンで元に戻ります）。購入しない行はごみ箱ボタンで削除します。',
    'For many lines (up to 2,000 per PR), copy the rows in Excel, press <b>Paste from Excel</b> and Ctrl+V, or paste into any cell of the table. Items that match the BOM update their rows; the rest become unplanned lines. Press <b>Add 10 rows</b> to type them in (Enter moves to the next row; rows left empty are not saved), or use <b>Download Excel</b> and <b>Import Excel</b>. The TOMAS PR form can be imported too. || 明細が多い場合（1件の申請で最大2,000行）は、Excelで行をコピーし<b>Excelから貼り付け</b>を押してCtrl+V、または表のセルに直接貼り付けます。BOMと一致する品目はその行を更新し、残りは計画外明細になります。手入力は<b>10行追加</b>を押します（Enterで次の行へ移り、空の行は保存されません）。<b>Excelをダウンロード</b>と<b>Excel取込</b>も使えます。TOMAS PR書式も取り込めます。',
    'A PR keeps the PR-Form’s own fields: press <b>PR-Form fields</b> to fill in material, treatment, detail, a needed-by date (when a line is needed before the request’s date) and a link to its drawing or quotation. Make a line a part of the line above it (valves under their manifold) with the branch button at the end of its row: the row indents and says which line it belongs to. Importing a PR-Form brings these fields and parts too, and Purchasing sees them in the ERP. || PRにはPR-Formの項目も保存できます。<b>PR-Form項目</b>を押して、材質・表面処理・詳細・必要日（申請日より前に必要な明細のみ）・図面または見積のリンクを入力します。行末の分岐ボタンで上の行の部品にできます（例：マニホールドの下のバルブ）。行は字下げされ、どの行の部品かが表示されます。PR-Formを取り込むとこれらの項目と部品も入り、購買はERPで確認できます。',
    'If you know who a line is bought from, put the name in that row’s <b>Supplier</b> column (type the name or code and pick from the list); if not, leave it empty. Once approved, the lines with a supplier become ERP PRs, one per supplier, and the lines without one go to the project’s <b>Purchase list</b> in the ERP, where Purchasing finds the supplier. One request can go both ways. A supplier not yet in the ERP (marked Not in the ERP) goes along as a name with its Purchase list line. A Supplier column in a pasted or imported Excel is read too. || 購入先が分かる明細は、その行の<b>仕入先</b>列に名前を入れます（名前またはコードを入力して一覧から選択）。分からなければ空欄のままにします。承認後、仕入先のある明細は仕入先ごとに1件ずつERPのPRになり、仕入先のない明細はERPの案件の<b>購入リスト</b>に入り、購買部が仕入先を探します。1件の申請で両方に分かれることもあります。ERP未登録の仕入先（「ERP未登録」と表示）は、名前として購入リストの明細に添えて送られます。貼り付け・取り込むExcelのSupplier列も読み込みます。',
    'When the project has a customer quotation (QT) in the ERP, the table has a <b>Quotation lines</b> column. Press <b>Select QT</b> in each row, open a QT number to see all its lines (item, quantity and quoted cost), and tick the lines the row is bought for. If the item is on no quotation yet, choose <b>No QT yet</b>: the line goes to the project’s Purchase list in the ERP, and Purchasing links a QT when they raise the PR. Every row needs one or the other before you submit. || 案件にERPの顧客見積（QT）がある場合、表に<b>見積明細</b>列が表示されます。各行で<b>見積明細を選択</b>を押し、見積番号を開いて全明細（品目・数量・見積原価）を確認し、その行が対象とする明細にチェックします。まだ見積にない品目は<b>見積なし</b>を選ぶと、その行はERPの案件購入リストに入り、購買部がPR作成時に見積を関連付けます。承認申請前に全行でどちらかを選びます。',
    'Check each module’s budget (Estimate budget, Earlier PRs, This PR, Left after this PR), fix every row with red text, then press <b>Submit for approval</b>: the PR is saved and sent for approval in one step. || Module別予算（見積予算、先行の購買申請、この購買申請、この申請後の残額）を確認し、赤字の行を全て直してから<b>承認申請</b>を押します。保存と承認申請が一度に行われます。',
    'Not ready to send? Press <b>Save Draft</b>, then later press the send button (Submit) at the left of its row in the list. A PR over its Unit’s or a module’s budget needs a <b>reason</b> in the box that appears before it can be submitted. The app’s own number starts with REQ and names the project and Unit, for example REQ-ME-PJ260091-MZ08-U001-03, so it is not taken for an ERP PR number. || まだ送らない場合は<b>下書き保存</b>を押し、後で一覧の行の左の送信ボタン（Submit）を押します。UnitまたはModuleの予算を超えるPRは、表示される欄に<b>理由</b>を入力しないと承認申請できません。アプリの申請番号はREQで始まり、ProjectとUnitを示します（例：REQ-ME-PJ260091-MZ08-U001-03）。ERPのPR番号と混同しないためです。'
  ], 'The PR has a number and an approval route: the head of its Unit’s discipline (or of the requester’s department when no Unit is chosen), then the final approver. || PR番号と承認経路（Unitの分野の責任者〈Unit未指定なら依頼者の部門長〉、次に最終承認者）が設定されます。',
    'A Draft PR can be withdrawn with <b>Cancel PR</b>, and its module budget is released. Substitutes and unplanned items within a module’s budget need no extra approval. || Draftの申請は<b>購買申請を取消</b>で取り消せ、Module予算が戻ります。Module予算内の代替品・計画外品に追加承認は不要です。') +
  P('21.2 Approve a PR: department head, then the final approver || 21.2 PRを承認：部門長、次に最終承認者', [
    'On Submit the PR goes first to the head of its Unit’s discipline (ME, EE, SW; another Unit such as Installation goes straight to the final approver; a PR with no Unit goes to the requester’s department head), who is notified in the app. The head opens Purchase Requisition or Approvals and checks that the PR is at their step. || Submitすると、PRはまずUnitの分野（ME・EE・SW）の責任者へ回り（Installationなど他のUnitは最終承認者へ直接、Unit未指定のPRは依頼者の部門長へ）、アプリで通知されます。部門長はPurchase RequisitionまたはApprovalsを開き、自分の工程か確認します。',
    'Review the lines, their kind (Planned / Substitute / Unplanned), the totals against each module’s budget and the requester’s reasons. || 明細、種類（計画通り・代替品・計画外）、Module別予算との比較、申請者の理由を確認します。',
    'Choose Approve or Reject. Reject needs a reason; Approve may be left without a comment unless a module is over its budget, which needs a reason. || ApproveまたはRejectを選びます。Rejectは理由が必須です。Approveはコメントなしで構いませんが、Module予算超過のPRは理由が必要です。',
    'After the department head approves, the PR goes to the final approver, who gets an in-app notice and an email. For IoT PRs the final approver may approve in the department head’s place. || 部門長の承認後、PRは最終承認者へ回り、アプリ通知とメールが届きます。IoTのPRは最終承認者が部門長に代わって承認できます。',
    'Each approval or rejection is sent to the requester as an in-app notice and an email, with who decided, their comment and the step it now waits for. Once fully approved, the email also says whether the PR is in the ERP or must be sent by hand. || 承認・却下のたびに、判断者・コメント・次の承認待ち工程が申請者にアプリ通知とメールで届きます。承認完了時は、PRがERPに登録されたか、手動送信が必要かもメールで知らせます。'
  ], 'Once fully approved, the PR is Approved and is sent to the ERP straight away. || 承認完了でPRはApprovedになり、直ちにERPへ送信されます。',
    'Requesters cannot approve their own PR, except the final approver at the final step of their own PR. Follow the approval route shown on the document. || 申請者は自分のPRを承認できません。ただし最終承認者は自分のPRの最終工程を承認できます。書類に表示された承認経路に従います。') +
  P('21.3 Send to the ERP and follow its status || 21.3 ERPへ送信し状態を確認', [
    'On full approval the system sends the request to Pegasus ERP in the requester’s name, by supplier: lines with a supplier become ERP PRs, one per supplier, and lines without one go to the project’s <b>Purchase list</b> in the ERP. The ERP column shows how many PRs went to suppliers, how many lines are in the Purchase list and how many are ordered. Open the request to see which way each line went, its status (waiting, in a PR, ordered, cancelled) and its ERP PR and PO numbers, and press <b>Refresh from the ERP</b> (the ERP is read at most once in 15 minutes). Requests sent earlier still show their one ERP PR number. || 承認完了時、システムが申請者名でPegasus ERPへ仕入先別に送信します。仕入先のある明細は仕入先ごとに1件ずつERPのPRになり、仕入先のない明細はERPの案件の<b>購入リスト</b>に入ります。ERP列には仕入先宛てPRの数、購入リストの明細数、発注済みの数が表示されます。申請を開くと明細ごとの送り先、状態（購買待ち、PR作成済み、発注済み、キャンセル）、ERPのPR番号とPO番号を確認でき、<b>ERPから更新</b>（ERPの読み取りは15分に1回まで）も使えます。以前に送信した申請は従来どおりERPのPR番号1件を表示します。',
    'If the ERP column shows <b>Waiting to send to ERP</b> or <b>ERP send failed</b>, the requester is notified. The requester opens the PR and presses <b>Send to ERP</b>; if it says the sign-in has ended, sign in again first. || ERP列が<b>ERP送信待ち</b>または<b>ERP送信失敗</b>の場合、申請者に通知されます。申請者がPRを開き<b>ERPへ送信</b>を押します。サインイン切れと表示されたら先にサインインし直します。',
    'If the ERP reports missing data such as the department, choose the right ERP department and send again. The same reference is reused, so the ERP does not create a second PR. || 部門などの不足をERPが返した場合は、正しいERP部門を選んで再送信します。同じ参照番号を使うため、ERPに重複PRは作られません。',
    'From then on Purchasing works in the ERP: quotations, a supplier for the Purchase list lines, approval and the PO. Click the ERP PR number or the ERP link to open it in the ERP (company network or VPN required). Taking a request back or cancelling it removes its lines still waiting in the Purchase list from the ERP for you; lines already on an ERP PR must be cancelled there by Purchasing first. || 以降は購買がERPで見積依頼、購入リストの明細の仕入先探し、承認、PO発行を行います。ERPのPR番号またはERPリンクを押すとERPで開けます（社内ネットワークまたはVPNが必要）。申請を差し戻す・取り消すと、購入リストで待っている明細はERPから自動で削除されます。ERPのPRに入った明細は、先に購買部がERP側で取り消す必要があります。',
    'Opening the PR list or a PR reads the latest status from the ERP. When the ERP has raised the PO, the status becomes <b>Ordered in ERP</b> with the PO number; if the ERP rejected or cancelled it, the status is Rejected with the reason. || PR一覧やPRを開くとERPの最新状態を読み込みます。ERPでPOが発行されると状態が<b>ERPで発注済み</b>になりPO番号が表示されます。ERPで却下・取消された場合はRejectedと理由が表示されます。'
  ], 'Every line of an approved request is on a PR to its supplier or in the project’s Purchase list in the ERP, and shows the PO number once ordered. || 承認済み申請の全明細が、ERPの仕入先宛てPRまたは案件の購入リストにあり、発注後はPO番号が表示されます。',
    'Each PR’s ERP status is read at most once every 15 minutes, so a change made in the ERP can take up to about 15 minutes to show. Do not create a new PR to replace one that failed to send; send the same PR again. || 各PRのERP状態は15分に1回まで読み込むため、ERPでの変更の表示に最大約15分かかります。送信に失敗したPRの代わりに新しいPRを作らず、同じPRを再送信します。'))

C('historical-pr', 'Historical PR: import, archive and compare || 過去PR：取込・履歴保管・予算比較', 'Purchase Requisition → Historical PR || Purchase Requisition → Historical PR', 'Purchasing / authorized import and mapping users || 購買・取込・紐付け権限者',
  P('22.1 Import an existing PR workbook || 22.1 既存PRブックを取り込む', [
    'Use Import historical PR and select an original <b>.xlsx up to 8 MB</b> in the supported TOMAS PR format. || Import historical PRで対応TOMAS PR書式の原本 <b>.xlsx、8 MB以下</b> を選びます。',
    'Check Preview: Project Number, revision, preparer/date, item count and totals by status. || PreviewでProject Number、版、作成者・日付、件数、状態別合計を確認します。',
    'Read strike-through and cancelled PO lines correctly: strike-through means the PR was issued, not demand cancelled. || 取消PO行と取消線の意味を区別します。取消線はPR発行済みであり、需要取消ではありません。',
    'Confirm only after reconciliation, then review Source version and download the stored original. || 照合後に確定し、Source versionと保存原本のダウンロードを確認します。',
    'If the live project does not yet exist, authorized users may retain the original project number as Awaiting project link. || 実Projectが未登録なら、権限者が元番号でProject紐付け待ちとして保管できます。'
  ], 'The archive retains the original file and separately traceable source versions. || 元ファイルと追跡可能な版履歴が保管されます。',
    'Historical PR imports create no live PO, receipt, stock movement or new purchase demand. This importer uses the supported THB workbook format. || 過去PR取込は実PO、入庫、在庫移動、新規購入需要を作成しません。対応するTHB建てブック書式を使います。') +
  P('22.2 Link a project and map estimate costs || 22.2 Projectと原価項目を紐付け', [
    'Once the project exists, use Link Project; its number must match the original project number exactly. || Project登録後にLink Projectを使い、番号を原本と完全一致させます。',
    'Select the source version and map known rows to items/modules in the current estimate. || Source versionを選び、確認できた行を現在の見積Item・Moduleに紐付けます。',
    'Manually link replacement lines for cancelled POs using evidence from the same workbook. || 取消POの代替行は同じブックの証拠に基づいて手動で関連付けます。',
    'Review Approved, Pending, Cancelled and Unknown separately. Active amount = Approved + Pending. || Approved、Pending、Cancelled、Unknownを別々に確認します。有効金額＝Approved＋Pendingです。',
    'Save mappings. If the estimate revision is stale, reload and remap against the current revision. || 紐付けを保存します。見積版が古い場合は再読込し、現行版に再紐付けします。'
  ], 'Variance covers mapped Active rows in that document, with traceable history. || その書類の紐付け済み有効行の差異と履歴を確認できます。',
    'Blank actual cost means unknown, not zero. Blank/zero estimate budget does not prove overspend. A newly imported source version starts without mappings; this view is not total project expenditure. || 実績原価の空欄は不明であり0ではありません。予算の空欄・0だけで超過とは断定できません。新しい取込版の紐付けは初期化され、この画面はProject全支出ではありません。'))

C('po', 'Purchase Orders: earlier in-app POs and POs from the ERP || Purchase Orders：アプリ内の旧POとERPのPO', 'No longer in the menu (this work is done in Pegasus ERP); the screen and its data are kept || メニューから外れました（この業務はPegasus ERPで行います）。画面とデータは残っています', 'Purchasing / PM / requesters || 購買・PM・申請者',
  P('23.1 Follow the PO of a PR sent to the ERP || 23.1 ERPへ送信したPRのPOを確認', [
    'New POs are raised only in Pegasus ERP; this app no longer has a Create PO button. || 新しいPOはPegasus ERPでのみ発行されます。このアプリにCreate POボタンはありません。',
    'See a PR’s PO number in Purchase Requisition: the Status column shows <b>Ordered in ERP</b> with the PO number, or open the PR and read its ERP strip. || PRのPO番号はPurchase Requisitionで確認します。Status列に<b>ERPで発注済み</b>とPO番号が表示されます。PRを開いてERP欄でも確認できます。',
    'For PO details, suppliers, prices or delivery dates, click the ERP PR number to open it in the ERP, or ask Purchasing. || POの詳細、仕入先、価格、納期はERPのPR番号を押してERPで開くか、購買に確認します。',
    'The Purchase Orders page keeps only the POs raised in this app before the ERP link; use it to find them and follow their receipts. || Purchase Orders画面にはERP連携前にアプリで発行したPOだけが残ります。その検索と入庫追跡に使います。'
  ], 'You know a PR’s PO number and order status from the ERP without entering it again in the app. || PRのPO番号と発注状況をアプリへ再入力せずにERPから確認できます。',
    'Receiving and stock for POs raised in the ERP are handled in the ERP, following Purchasing and warehouse procedures. || ERPで発行したPOの入庫と在庫は、購買・倉庫の手順に従いERPで処理します。'))

C('receiving', 'Goods Receiving: full and partial receipts || Goods Receiving：全量・分納入庫', 'No longer in the menu (this work is done in Pegasus ERP); the screen and its data are kept || メニューから外れました（この業務はPegasus ERPで行います）。画面とデータは残っています', 'Receiving staff / warehouse || 入庫担当・倉庫',
  P('24.1 Record a GRN for goods actually received || 24.1 実際の到着品でGRNを記録', [
    'Open the PO’s receive action and match PO number/supplier with the delivery note. || POの入庫操作を開き、納品書とPO番号・仕入先を照合します。',
    'Enter delivery note reference and received date. || 納品書番号と受領日を入力します。',
    'Enter actual received quantity for each line and split accepted versus damaged/rejected quantity as the form requires. || 各行の実受領数量を入力し、合格数量と破損・不合格数量を分けます。',
    'Check against outstanding receivable quantities and save the receipt draft. || 入庫可能残数量を超えていないか確認し、下書き保存します。',
    'Open Goods Receiving, inspect the GRN and use Confirm with the appropriate permission once inspection is complete. || Goods ReceivingでGRNを確認し、検品完了後に権限のある担当者がConfirmします。'
  ], 'Confirmed accepted goods enter stock, damaged goods enter quarantine and PO outstanding quantities are correct. || 確定後、合格品は在庫、破損品は隔離に入り、PO未入庫数量が正しく更新されます。',
    'A draft does not post stock. Record each actual delivery separately; do not receive the full order before it arrives. || 下書きでは在庫計上されません。分納ごとに実数を記録し、未到着分を先に入庫しないでください。') +
  P('24.2 Verify receipts and handle exceptions || 24.2 入庫後の確認と例外処理', [
    'Check Inventory balances against the confirmed GRN. Ask the material controller for event-level ledger investigation when needed. || Inventory残高と確定GRNを照合します。イベント別台帳の調査は資材管理者へ依頼します。',
    'Route quarantined goods to the Inventory Controller for Accept, Return to Supplier or Scrap. || 隔離品は在庫管理者へ回し、合格、仕入先返品、廃棄を判断します。',
    'For incorrect confirmed receipts, report PO/GRN numbers and facts to the controller, then use the permitted stock-correction process. || 確定入庫の誤りはPO・GRN番号と事実を管理者へ伝え、許可された在庫修正手順を使います。'
  ], 'Received and usable quantities remain distinct, with references for corrections. || 受領数量と使用可能数量が区別され、修正の参照記録が残ります。'))

C('inventory', 'Inventory: balances, adjustments and quarantine || 在庫：残高・調整・隔離品', 'No longer in the menu (this work is done in Pegasus ERP); the screen and its data are kept || メニューから外れました（この業務はPegasus ERPで行います）。画面とデータは残っています', 'Warehouse / controllers / stock readers || 倉庫・在庫管理者・閲覧権限者',
  P('25.1 Read balances and trace movements || 25.1 在庫残高と移動元を確認', [
    'Open Stock Balances and search item, part number, description or brand; use reorder filters when needed. || Stock Balancesで品目、部品番号、説明、ブランドを検索し、必要なら再発注対象を絞ります。',
    'Distinguish usable, quarantined, reserved, available and on-order quantities; inspect average cost and value. || 使用可能、隔離、引当済み、引当可能、発注中を区別し、平均単価と評価額を確認します。',
    'Trace a change through its source GRN, MIR, return or adjustment document. || 変動を元GRN、MIR、返却、調整書類まで追跡します。',
    'Ask the controller for detailed ledger events if needed; the current Stock Balances screen does not offer a ledger drill-down button. || 詳細イベント台帳が必要なら管理者へ依頼します。現行Stock Balances画面に台帳詳細ボタンはありません。'
  ], 'Balances agree with relevant source documents and are not confused with reservations. || 残高が元書類と一致し、引当と実出庫を混同していません。') +
  P('25.2 Request a stock-count adjustment || 25.2 棚卸差異の調整を申請', [
    'Count the actual item and document the difference and evidence before requesting an adjustment. || 実棚を確認し、差異と証拠を記録してから調整申請します。',
    'Open Adjustments &amp; Quarantine → adjustment action; choose item/location and enter signed quantity plus reason. || Adjustments &amp; Quarantineの調整操作で品目・場所を選び、増減符号付き数量と理由を入力します。',
    'Review positive/negative direction and submit for approval. || 増減方向を確認して承認申請します。',
    'Another authorized approver reviews the request. After approval, check the new balance and reference. || 別の権限者が審査します。承認後に残高と参照を確認します。'
  ], 'Stock changes through the approved adjustment with a reason and audit trail. || 理由と履歴付きの承認済み調整で在庫が変動します。',
    'Do not hide differences by editing master data or creating a false receipt/issue. || マスター変更や架空入出庫で差異を隠さないでください。') +
  P('25.3 Decide the disposition of quarantined goods || 25.3 隔離品の処置を決める', [
    'Open the quarantined receipt/lot and inspect quantity, condition and source GRN. || 隔離入庫・ロットを開き、数量、状態、元GRNを確認します。',
    'Choose Accept to usable stock, Return to Supplier or Scrap according to the actual decision and your permission. || 実際の判断と権限に従い、使用可能在庫へのAccept、仕入先返品、廃棄を選びます。',
    'Enter quantity and required reason/reference; review before confirming. || 数量、必須理由・参照を入力し、確認して確定します。',
    'Check the remaining quarantine and resulting usable stock or outbound movement. || 隔離残高と処理後の使用可能在庫・出庫を確認します。'
  ], 'The decision is traceable and quarantine is not treated as available material before acceptance. || 処置を追跡でき、合格処理前の隔離品を使用可能在庫に含めていません。'))

C('issues', 'Material Issues: request, issue, receive and return || 資材出庫：申請・払出・受領・返却', 'No longer in the menu (this work is done in Pegasus ERP); the screen and its data are kept || メニューから外れました（この業務はPegasus ERPで行います）。画面とデータは残っています', 'Requesters / approvers / warehouse / recipients || 申請者・承認者・倉庫・受領者',
  P('26.1 Request material with an MIR || 26.1 MIRで資材を申請', [
    'Open Material Issues → New MIR and select the project/released BOM. || Material Issues → New MIRでProject・Released BOMを選びます。',
    'Set the required date, recipient or purpose as offered and select material lines. || 必要日、受領者、用途などを入力し、資材行を選びます。',
    'Check remaining demand, available/reserved stock and request quantities. || 残需要、使用可能・引当在庫、申請数量を確認します。',
    'Submit and record the MIR number and approval state. || 提出し、MIR番号と承認状態を確認します。'
  ], 'The request references the correct BOM and waits for authorized approval. || 正しいBOMに紐づく申請が権限者の承認待ちになります。') +
  P('26.2 Approve, issue and acknowledge receipt || 26.2 承認・払出・受領確認', [
    'The approver checks purpose, quantities and stock before approving or rejecting with required comments. || 承認者は用途、数量、在庫を確認し、必要コメント付きで承認・却下します。',
    'Warehouse opens the approved MIR, prepares the permitted quantity and checks item/recipient against the physical handover. || 倉庫は承認済みMIRで数量を準備し、実際の引渡しと品目・受領者を照合します。',
    'Use Issue to post the actual outbound quantity and inspect the updated balance. || Issueで実払出数量を計上し、在庫更新を確認します。',
    'The actual authorized recipient confirms receipt through the MIR. || 実際の権限のある受領者がMIRで受領確認します。'
  ], 'Approval, warehouse issue and recipient acknowledgement are separately traceable. Inspect Chain of custody for requester, approver, issuer, recipient and times. || 承認、倉庫払出、受領者確認を個別に追跡できます。Chain of custodyで申請者、承認者、払出者、受領者、日時を確認します。',
    'Requesters cannot approve their own MIR. Issue and confirmation of receipt are separate events. || 申請者は自分のMIRを承認できません。払出と受領確認は別のイベントです。') +
  P('26.3 Return unused material || 26.3 未使用資材を返却', [
    'Open the original MIR and verify issued, received and already returned quantities. || 元MIRで払出、受領、返却済み数量を確認します。',
    'Use the supported Return action with actual item, quantity and reason. || Returnで実際の品目、数量、理由を記録します。',
    'Return no more than the remaining net issued quantity and complete the warehouse confirmation required by the screen. || 純払出残数量を超えない範囲で返却し、画面で必要な倉庫確認を完了します。',
    'Check returned totals and stock against the original MIR. || 返却合計と在庫を元MIRに照合します。'
  ], 'The custody chain remains intact from request through return. || 申請から返却までの受渡し履歴が維持されます。'))

C('approvals', 'Approvals: central material queue || Approvals：資材承認の共通窓口', 'Approvals || Approvals', 'Authorized procurement approvers / inventory controllers || 購買承認権限者・在庫管理者',
  P('27.1 Process the central approval queue || 27.1 共通承認待ちを処理', [
    'Open Approvals and review the available PR, material issue and stock-control requests for your role. || Approvalsで役割に応じたPR、出庫、在庫管理の申請を確認します。',
    'Open the source document, review quantities, budgets, reasons and the current approval step. || 元書類を開き、数量、予算、理由、現在の承認工程を確認します。',
    'Approve or reject only when you are the authorized actor, entering the required explanation. || 自分が権限のある処理者の場合のみ承認・却下し、必須説明を入力します。',
    'Refresh the queue and verify source-document status and history. || 一覧を再読込し、元書類の状態と履歴を確認します。'
  ], 'Only eligible requests are processed and each decision is recorded at its source. || 対応権限のある申請が処理され、元書類に判定が記録されます。',
    'This is a material approval queue. Estimate, resource plans, reports and digital signatures keep their own review/approval screens. || この画面は資材承認用です。見積、リソース計画、報告書、電子署名はそれぞれの審査・承認画面を使います。'))

C('knowledge', 'Knowledge Hub: find and control team knowledge || Knowledge Hub：チームの知識を検索・管理', 'Knowledge Hub || Knowledge Hub', 'Employees / document owners / reviewers / publishers || 従業員・書類責任者・審査者・公開担当',
  P('28.1 Find solutions and reusable documents || 28.1 ソリューションと再利用資料を探す', [
    'Open Solutions &amp; Sales Materials. Search solution, document or filename and filter language/format. || Solutions &amp; Sales Materialsでソリューション、資料名、ファイル名を検索し、言語・形式で絞ります。',
    'Open the relevant category and its SharePoint file; verify source permissions and revision before use. || 分類からSharePointファイルを開き、利用前に元ファイルの権限と版を確認します。',
    'Use Standards Register to search controlled documents by number, title, tag, owner or category. || Standards Registerでは管理文書を番号、名称、タグ、責任者、分類で検索します。',
    'Filter type, status, category, confidentiality, language or review due date, then open details. || 種類、状態、分類、機密区分、言語、見直し期限で絞り、詳細を開きます。',
    'Read the published revision, download permitted files and inspect Revision History before citing them. || 公開版を読み、権限のあるファイルをダウンロードしてRevision Historyを確認してから引用します。'
  ], 'The document suits the work and its owner/current revision are known. || 業務に適した資料と、その責任者・使用版が明確です。',
    'Sales Materials is an index of source links, not proof every file is current. App access does not grant additional SharePoint access. || Sales Materialsは元ファイルへの索引で、全ファイルが最新版とは限りません。アプリ利用権限でSharePoint権限が増えることはありません。') +
  P('28.2 Create, review and publish a controlled document || 28.2 管理文書を作成・審査・公開', [
    'Authorized users create a Standards Register document with number/title, type, category, owner, language, confidentiality and required metadata. || 権限者がStandards Registerで番号・名称、種類、分類、責任者、言語、機密区分、必須情報を登録します。',
    'Create/upload a revision with change type, change summary and effective/review dates as offered. || 改訂種別、変更概要、適用・見直し日を設定して版を作成・アップロードします。',
    'Open the revision and submit for Review. Designated reviewers read and record decisions at the shown steps. || 版を開いてReviewへ提出し、担当者が表示手順で内容確認と判定を記録します。',
    'Authorized publishers Publish only when conditions are satisfied and assign required acknowledgements when needed. || 条件を満たした版を公開権限者がPublishし、必要なら確認対象者を指定します。',
    'Create a new revision for content changes. Archive obsolete documents with the required reason and permission. || 内容変更は新版を作り、不要文書は権限と理由に従ってArchiveします。'
  ], 'The register identifies the current published revision and preserves earlier versions separately from drafts. || 現在の公開版を識別でき、旧版と下書きが区別されて保管されます。') +
  P('28.3 Presentations, articles and collaboration || 28.3 提案資料・技術記事・共同作業', [
    'Use Presentation Library to find/open presentations or upload with metadata when allowed. || Presentation Libraryで資料を検索・閲覧し、権限があれば管理情報付きでアップロードします。',
    'Use Technical Knowledge to find/write how-to articles, lessons learned and troubleshooting instructions. || Technical Knowledgeで手順、教訓、問題解決の記事を検索・作成します。',
    'Open Shared &amp; Project items to read comments and contribute within your access. || Shared &amp; Projectで共有・Project関連情報を開き、権限内でコメント確認・共同編集します。',
    'Use the offered bookmarks, comments and related-work links for later reference and coordination. || Bookmark、コメント、関連業務リンクを活用して参照・調整します。'
  ], 'Knowledge and files are in appropriate categories with a reusable source context. || 知識とファイルが適切に分類され、再利用のための情報源が残ります。') +
  P('28.4 Acknowledge documents and refresh the library || 28.4 文書確認とライブラリー更新', [
    'Open My Acknowledgements, read the assigned revision and acknowledge it yourself. || My Acknowledgementsで指定版を読み、本人が確認済みにします。',
    'Administrators maintain the categories/control data available in Knowledge Admin. || 管理者はKnowledge Adminで提供される分類・管理情報を保守します。',
    'Sales Materials maintainers use Auto update. Production requests the displayed Microsoft read permission; Team Test uses the latest downloaded XLSX. || Sales Materials管理者はAuto updateを使います。Productionは表示されたMicrosoft読取権限、Team Testは最新のダウンロード済みXLSXを使用します。',
    'Review the comparison before publishing an updated index for the team. || 比較内容を確認してから更新索引を公開します。'
  ], 'Acknowledgement identifies both person and revision; library updates are reviewed. || 確認者と文書版が記録され、ライブラリー更新が確認済みになります。') +
  P('28.5 Manage access, related records and comments || 28.5 権限・関連レコード・コメントを管理', [
    'In document details → Related records, add/remove permitted links after checking source type and record number. || 詳細のRelated recordsで元種類と番号を確認してから許可されたリンク追加・削除を行います。',
    'Use Comments to add/reply and manage threads through the actions available to you. || Commentsで投稿・返信し、権限に応じたスレッド操作を行います。',
    'Authorized managers open Access, choose User, Department or Project and a level: View, Download, Comment, Edit, Review, Approve or Manage. || 管理権限者はAccessでUser・Department・Projectと、View・Download・Comment・Edit・Review・Approve・Manageの権限を選びます。',
    'Check the recipient and level before Grant access; revoke the correct row when no longer needed. || Grant access前に対象と権限を確認し、不要になった権限は正しい行から撤回します。',
    'Use Audit for history and Helpful / Not helpful on articles to give feedback from actual use. || Auditで履歴を確認し、記事のHelpful・Not helpfulで利用に基づく評価を行います。'
  ], 'Links, discussions and access match the document’s purpose. || 関連、議論、権限が文書の用途に合っています。',
    'Project ID in access grants means the system record ID. If unknown, ask the administrator rather than guessing from the PJ number. || 権限付与のProject IDはシステム内部のレコードIDです。不明なら管理者に確認し、PJ番号から推測しないでください。') +
  P('28.6 Maintain working documents, categories and numbering || 28.6 作業文書・分類・採番を管理', [
    'For Working documents, use offered Editing / Shared / Final states according to file readiness. || Working文書では完成度に応じてEditing・Shared・Finalを使います。',
    'Authorized users can Restore archived documents with a reason, then verify the usable revision. || 権限者は理由付きでArchive文書をRestoreし、参照可能な版を確認します。',
    'In Knowledge Admin, add/edit categories with parent, order, multilingual names, default type and Active state. || Knowledge Adminで親分類、順序、多言語名称、既定種類、Activeを設定して分類を追加・編集します。',
    'In Document number sequences, maintain prefix, scope, description, last number, padding and state. Existing sequence numbers can only move forward. || Document number sequencesでPrefix、Scope、説明、最終番号、桁数、状態を管理します。既存番号は前進方向にのみ変更できます。'
  ], 'The library structure and numbering remain usable and consistent. || ライブラリー構成と採番の連続性が維持されます。',
    'Do not use Superseded, Archived or Expired documents as the basis for new work; find the effective revision. || 新規業務ではSuperseded・Archived・Expiredを根拠にせず、有効版を探します。'))

C('downloads', 'Download Center: software, project repositories and Skill Hub || ダウンロードセンター：ソフトウェア・リポジトリ・Skill Hub', 'Download Center || ダウンロードセンター', 'All employees / engineers who keep project code || 全従業員・プロジェクトコード担当エンジニア',
  P('29.1 Download department software and files || 29.1 部門のソフトウェアとファイルをダウンロード', [
    'Open <b>Download Center</b>, tab <b>Software &amp; files</b>, and search by file name, description or category. || <b>ダウンロードセンター</b>の<b>ソフトウェアとファイル</b>タブで、ファイル名、説明、カテゴリで検索します。',
    'Check the version, size and update date; a file marked <b>Recommended</b> is the one to use. || バージョン、サイズ、更新日を確認します。<b>おすすめ</b>の付いたファイルが推奨版です。',
    'Press <b>Download</b>. The file comes straight from the department NAS, and the number of people who downloaded it is counted. || <b>ダウンロード</b>を押します。ファイルは部門のNASから直接配信され、ダウンロードした人数が記録されます。'
  ], 'You have the version you need, such as TMTDesk. || TMTDeskなど必要なバージョンを入手できます。',
    'Administrators add or replace files by copying them into a category folder on the NAS, as the screen shows; there is no upload on the page. || 管理者は画面に表示されるNASのカテゴリフォルダーへコピーしてファイルを追加・置換します。画面からのアップロードはありません。') +
  P('29.2 Keep project source code in a repository || 29.2 プロジェクトのソースコードをリポジトリに保管', [
    'In <b>Project repositories</b>, search or filter by project. Authorized users press <b>New repository</b>, give it an English name and link it to a project. || <b>プロジェクトのリポジトリ</b>でプロジェクトごとに検索・絞り込みます。権限者は<b>新規リポジトリ</b>で英字名を付け、プロジェクトに紐付けます。',
    'Open a repository to see its code tree, README and <b>Change history</b>; use <b>Download ZIP</b> for the whole set. || リポジトリを開くとコードツリー、README、<b>変更履歴</b>を確認できます。一式は<b>ZIP をダウンロード</b>で取得します。',
    'Send code with <b>Upload code</b> (a whole .zip or several files, with a change message), or <b>Clone with git</b> and push. When git asks for a password, enter a TMTHub access token. || <b>コードをアップロード</b>（.zip一式または複数ファイルと変更メッセージ）で送るか、<b>git でクローン</b>してpushします。gitがパスワードを求めたらTMTHubのアクセストークンを入力します。'
  ], 'Project code is on the department NAS with a history of who changed what and when. || プロジェクトのコードが部門NASに保管され、誰がいつ何を変更したか追跡できます。',
    'Files over the page’s upload ceiling go through git push. || 画面の上限を超えるファイルはgit pushで送ります。') +
  P('29.3 Install a Claude Code / Codex skill || 29.3 Claude Code・Codexのスキルをインストール', [
    'In <b>Skill Hub</b>, search for a skill and press <b>View SKILL.md</b> to read what it does. || <b>Skill Hub</b>でスキルを検索し、<b>SKILL.md を表示</b>で内容を確認します。',
    'Press <b>Install for Claude</b> or <b>Install for Codex</b> to download a .cmd file, then double-click it to install. || <b>Claude にインストール</b>または<b>Codex にインストール</b>で.cmdファイルをダウンロードし、ダブルクリックしてインストールします。',
    'Restart Claude Code or Codex to see the installed skill. || Claude CodeまたはCodexを再起動するとスキルが表示されます。'
  ], 'The skill is ready in Claude Code or Codex on your computer. || 自分のPCのClaude CodeまたはCodexでスキルを使えます。',
    'Installing replaces an existing skill of the same name. || 同名の既存スキルは置き換えられます。'))

C('site-monitor', 'Site Monitor: watch programs at customer sites || Site Monitor：顧客サイトのプログラム監視', 'Site Monitor || Site Monitor', 'Engineers looking after sites / responsible persons 1-2-3 / site managers || サイト担当エンジニア・担当者1-2-3・サイト管理権限者',
  P('30.1 Check status and acknowledge problems || 30.1 状態を確認し問題を受領', [
    'Open <b>Site Monitor</b> and read each site’s status: <b>Healthy</b>, <b>Problem</b>, <b>Offline</b>. The page updates itself every 20 seconds. || <b>Site Monitor</b>で各サイトの状態（<b>正常</b>、<b>問題あり</b>、<b>オフライン</b>）を確認します。画面は20秒ごとに自動更新されます。',
    'Open a site to see its <b>Programs &amp; services</b>, CPU, memory, uptime and the machines (agents) reporting from TMT Control Panel. || サイトを開くと<b>プログラム / サービス</b>、CPU、メモリ、稼働時間、TMT Control Panelから報告するマシン（エージェント）を確認できます。',
    'When a program stops unexpectedly or a machine stops reporting, the <b>responsible people</b> are emailed in order. Whoever takes it presses <b>Acknowledge (stop escalating)</b> so the next person is not emailed. || プログラムの予期しない停止やマシンの報告停止が起きると、<b>担当者</b>へ順番にメールが送られます。対応する人は<b>確認（エスカレーション停止）</b>を押し、次の担当者への送信を止めます。',
    'Use <b>Resolved problems (14 days)</b> to review when problems recovered. || <b>解決済みの問題（14 日間）</b>で復旧した時刻を確認します。'
  ], 'You know which sites have problems and that someone has taken them. || 問題のあるサイトと受領済みであることが分かります。') +
  P('30.2 Start / Stop / Restart and remote access || 30.2 Start・Stop・Restartとリモート接続', [
    'Users with control rights press Start, Stop or Restart on a program and confirm; the command is recorded under their name. || 操作権限者がプログラムのStart、Stop、Restartを押して確定します。コマンドは操作者名で記録されます。',
    'Follow the result in <b>Recent commands</b> (waiting / running / succeeded / failed / expired). || 結果は<b>最近のコマンド</b>（待機・実行中・成功・失敗・期限切れ）で確認します。',
    'To work on the machine yourself, press <b>Remote with TMTDesk</b> (the machine’s TMTDesk ID must be set, and the machine password is still needed). || マシンを直接操作する場合は<b>TMTDesk でリモート</b>を押します（マシンのTMTDesk IDの設定が必要で、マシンのパスワードも必要です）。'
  ], 'The program changes state as commanded, with a record of who sent it. || プログラムがコマンドどおりに状態を変え、操作者が記録されます。',
    'Commands cannot be sent when the machine is offline, the site is inactive, or remote control is turned off in TMT Control Panel on that machine. || マシンがオフライン、サイトが監視停止中、またはそのマシンのTMT Control Panelでリモート操作がオフの場合はコマンドを送れません。') +
  P('30.3 Add sites, machines and responsible people || 30.3 サイト・マシン・担当者を追加', [
    'Site managers press <b>Add site</b> and set the name, location and responsible people 1-2-3 with the escalation style (one by one or all at once). || サイト管理権限者が<b>サイトを追加</b>で名称、所在地、担当者1-2-3と通知方法（順番または同時）を設定します。',
    'Under <b>Machines (agents)</b>, add a machine to create an agent key and enter it in TMT Control Panel on that machine. || <b>マシン（エージェント）</b>でマシンを追加してエージェントキーを作成し、そのマシンのTMT Control Panelに入力します。',
    'If a key leaks or the machine changes, use <b>New key</b> (the old key stops working at once) or remove the machine from the site. || キーの漏えいやマシン交換時は<b>新しいキー</b>（旧キーは即時無効）を使うか、マシンをサイトから削除します。'
  ], 'The machine reports in, and the responsible people are emailed when something goes wrong. || マシンから報告が届き、問題発生時に担当者へメールが送られます。'))

C('installed-base', 'Installed Base: register of customer equipment || 納入機器台帳：顧客の機器登録', 'Installed Base || 納入機器台帳', 'Engineers / PM / register maintainers || エンジニア・PM・台帳管理権限者',
  P('31.1 Find and register equipment || 31.1 機器を検索・登録', [
    'Open <b>Installed Base</b> and search by asset number, name, serial, model, IP or customer; filter by customer, status, category or <b>Warranty</b>, e.g. expiring within 60 days. || <b>納入機器台帳</b>で機器番号、名称、シリアル、型式、IP、顧客で検索し、顧客、状態、分類、<b>保証</b>（例：60 日以内に保証終了）で絞り込みます。',
    'Authorized users press <b>Register asset</b>; an AST-xxxxxx number is assigned. Enter customer, customer site, project, make, model, serial, IP, installed location, installed date and warranty end. || 権限者が<b>機器を登録</b>を押すとAST-xxxxxx番号が付きます。顧客、顧客拠点、プロジェクト、メーカー、型式、シリアル、IP、設置場所、設置日、保証期限を入力します。',
    'For software, enter the TMTHub repository and link the <b>Monitored program</b> in Site Monitor to see its live state from the register. || ソフトウェアはTMTHubリポジトリを入力し、Site Monitorの<b>監視対象プログラム</b>を紐付けると台帳から稼働状態を確認できます。'
  ], 'The equipment has an AST number linked to its customer, project and Site Monitor. || 機器にAST番号が付き、顧客、プロジェクト、Site Monitorに紐付きます。') +
  P('31.2 Record history and remove from the register || 31.2 履歴を記録し台帳から削除', [
    'Open the asset; in <b>Asset history</b> choose the entry type, write what was done, e.g. replaced the power supply or a routine check, and press <b>Add entry</b>. || 機器を開き<b>履歴</b>で記録の種類を選び、作業内容（例：電源交換、定期点検）を書いて<b>記録</b>を押します。',
    'When the model or firmware changes, edit the asset; the change is recorded in its history. || 型式やファームウェアが変わったら機器を編集します。変更は履歴に記録されます。',
    'For equipment that has been taken out, use <b>Remove from register</b> as your permission allows. || 撤去した機器は権限に応じて<b>台帳から削除</b>を使います。'
  ], 'Each piece of equipment has a traceable history of installation, repairs and changes. || 各機器の設置、修理、変更の履歴を追跡できます。'))

C('signature','Personal signatures and company stamps || 個人署名と社印の設定', 'User menu → My signature / Company Stamps || ユーザーメニュー → My signature / Company Stamps', 'Signers / authorized stamp administrators || 署名者・社印管理権限者',
  P('32.1 Prepare your own signature specimen || 32.1 自分の署名見本を準備', [
    'Open My signature and check for your Active specimen. || My signatureで自分のActive署名見本を確認します。',
    'Use Create / Replace to draw, upload or type your name using the offered methods. Verify that it is legible and your own mark. || Create・Replaceで描画、アップロード、氏名入力の方法を使い、判読可能な自分の署名か確認します。',
    'Add initials or a short signature for drawing title blocks if needed, then Save specimen. || 必要なら図面枠用のイニシャル・略式署名を追加し、Save specimenします。',
    'Use supported specimen-management actions for changes; subsequent signing uses the Active specimen. || 変更は見本管理操作を使います。次回以降の署名にはActiveの見本を使います。'
  ], 'Your Active specimen is ready for your own signing steps. || 自分の署名工程で使うActive見本が用意されています。',
    'Saving a specimen does not sign a document or replace signatures in previously signed evidence. || 見本保存は書類への署名ではなく、過去の署名証拠の画像も変更しません。') +
  P('32.2 Register company stamps and check authority || 32.2 社印登録と使用権限の確認', [
    'Open Company Stamps and inspect stamp records and status. || Company Stampsで社印一覧と状態を確認します。',
    'Authorized users use New stamp to register the company-assigned stamp and image. Grant/revoke authority are separate stamp actions. || 権限者はNew stampで会社から指定された印と画像を登録します。使用権限の付与・撤回は別操作です。',
    'Before stamping, check authorized person, document classes and validity period. || 押印前に権限者、書類種類、有効期間を確認します。',
    'If a stamp or authority is unavailable, contact the administrator; do not substitute another stamp merely to pass submission. || 印や権限がない場合は管理者へ連絡し、提出条件を通す目的で別印を代用しないでください。'
  ], 'Stamps are used only by authorized people and within the granted scope. || 権限のある本人が付与範囲内で社印を使用します。',
    'Admin does not automatically carry business stamping authority. Flows that do not require a stamp can proceed without one. || Admin権限だけでは業務上の押印権限は得られません。社印不要のフローでは未選択で進められます。') +
  P('32.3 Grant/revoke stamp authority and read signature flows || 32.3 社印権限の付与・撤回と署名フロー確認', [
    'Users authorized to Grant open the correct stamp and select a grantee, document scope and validity, then save. || Grant権限者が正しい社印を開き、付与相手、書類範囲、有効期間を設定して保存します。',
    'To revoke, choose that person’s row, use Revoke with a reason and verify state. || 撤回時は対象者の行でRevokeと理由を記録し、状態を確認します。',
    'Read Signature flows for document class, template version, mandatory blocks, ordered/any-order steps and distinct-person rules. || Signature flowsで書類種類、Template版、必須署名欄、順次・順不同、同一人物禁止条件を確認します。',
    'Request flow changes from the responsible administrator; this tab is a reference view, not a template editor. || フロー変更は担当管理者へ依頼します。このタブは参照画面でありTemplate編集画面ではありません。'
  ], 'You know who can stamp and the required steps for each class. || 押印できる人と書類種類ごとの必須工程が分かります。',
    'An existing request uses the template version captured for its round; a newer template does not immediately rewrite pending requests. || 進行中の依頼はその回のTemplate版を使い、新Templateが承認待ち依頼を即座に書き換えることはありません。'))

C('signing', 'Sign Inbox and Signed Documents || Sign InboxとSigned Documents', 'Sign Inbox / Signed Documents || Sign Inbox / Signed Documents', 'Named preparers / reviewers / approvers || 指定された作成者・審査者・承認者',
  P('33.1 Sign at your own step || 33.1 自分の工程で署名', [
    'Open Sign Inbox and a request at your step. Check document number, project, revision and previous signers. || Sign Inboxで自分の工程の依頼を開き、番号、Project、版、前の署名者を確認します。',
    'Read the full source file. Use Preview, move &amp; resize signature when placement is needed. || 原本を全て読み、配置が必要ならPreview, move &amp; resize signatureを開きます。',
    'Choose the page and drag/resize the signature box or enter coordinates. Arrow keys move it; Shift + arrows resize it. || ページを選び、枠を移動・拡縮または座標入力します。矢印キーは移動、Shift＋矢印はサイズ変更です。',
    'If this step grants stamp authority, select and position the stamp separately. Verify page/positions and use Use these positions. || この工程で社印権限がある場合は印を別途選んで配置し、ページ・位置を確認してUse these positionsを押します。',
    'Read the consent and select SIGN DOCUMENT only when ready. Return incorrect content with the required reason. || 同意内容を読み、準備できたらSIGN DOCUMENTを実行します。不備があれば理由付きで差し戻します。'
  ], 'Your identity/time is recorded and the request moves to the next step or completion. || 本人と日時が記録され、次工程または完了へ進みます。',
    'Use these positions confirms placement only. Positioned signing supports readable PDF/PNG/JPEG, with PDFs of 1–200 pages. Obtain a supported source if encrypted, unreadable or externally digitally signed. || Use these positionsは位置確定だけで、署名ではありません。読取可能なPDF・PNG・JPEG、PDFは1～200ページが対象です。暗号化、読取不可、外部電子署名付きの場合は適切な元ファイルを用意します。') +
  P('33.2 Inspect signed files and history || 33.2 署名済みファイルと履歴を確認', [
    'Search Signed Documents by document/project and check status. || Signed Documentsで番号・Projectを検索し、状態を確認します。',
    'Open details for file revision, request rounds, signers and evidence. || 詳細でファイル版、依頼回、署名者、証拠を確認します。',
    'After mandatory steps finish, use View signed file and download; check Downloads. || 必須工程完了後にView signed fileで表示・ダウンロードし、Downloadsを確認します。',
    'Read earlier rounds or use the document’s verification code/link to inspect the record in the system. || 過去の回を確認するか、書類の検証コード・リンクでシステム記録を確認します。'
  ], 'The output and evidence correspond to the intended revision and completed state. || 出力と証拠が意図した版・完了状態に一致します。',
    'Some older outputs are HTML certificates; positioned rounds produce PDF outputs with an appendix. Completed signatures cannot be repositioned; use a new revision and round. || 旧出力にはHTML証明書があり、位置指定する回では付録付きPDFを作成します。完了署名は位置変更できず、新版・新しい回が必要です。') +
  P('33.3 Import and release a design drawing || 33.3 設計図面を取り込んで承認発行', [
    'The PM prepares a leaf Design task in Project Schedule and assigns its Member/PIC. || PMがProject Scheduleに末端のDesign Taskを用意し、Member・PICを割り当てます。',
    'The assigned member opens the row → Import Drawing, selects a supported PDF/image/project file and freezes its revision. || 担当者が行のImport Drawingから対応PDF・画像・Projectファイルを選び、版を固定します。',
    'Open the new drawing in Signed Documents → Request signatures and check named signers and any stamp. || Signed Documentsの新図面でRequest signaturesを選び、指定署名者と必要な社印を確認します。',
    'The preparer signs Drawn by, project Lead engineer signs Checked by, then project Manager signs Approved by. || 作成者がDrawn by、ProjectのLead engineerがChecked by、ManagerがApproved byの順に署名します。',
    'If returned, the preparer imports a replacement revision and starts a new round; verify all three completed steps. || 差し戻し時は作成者が代替版を取り込み、新しい回を開始します。3工程すべての完了を確認します。'
  ], 'The drawing links its task/project and has three different named signers. || 図面がTask・Projectに紐づき、異なる指定3名の署名が揃います。',
    'All three must be Active with valid rights/specimens. Lead engineer and Manager are the people named on the project, not any user with the same role title. || 3名ともActiveで有効な権限・署名見本が必要です。Lead engineer・ManagerはProjectに指定された本人であり、同じ役割名の別ユーザーではありません。') +
  P('33.4 Freeze other documents and request signatures || 33.4 その他の書類を固定して署名依頼', [
    'Store the original under Project → Documents, then use the authorized create/Freeze action in Signed Documents. || 原本をProject → Documentsに保管し、Signed Documentsで権限のある作成・Freeze操作を使います。',
    'Select Project, Stored file, Document class, Revision and Title. Drawings also require My Design task. || Project、Stored file、Document class、Revision、Titleを選びます。DrawingはMy Design taskも必要です。',
    'Use Freeze document, open its details and select Request signatures. || Freeze documentで版を固定し、詳細からRequest signaturesを選びます。',
    'Check template steps and permitted signer/stamp options, then submit the request. || Templateの工程と許可された署名者・社印選択を確認し、依頼を送信します。',
    'Track details/Sign Inbox until complete; use New revision with a reason when the source file must change. || 詳細・Sign Inboxで完了まで追跡し、原本変更時は理由付きNew revisionを使います。'
  ], 'The signing file is frozen to a revision and a round has responsible people. || 署名対象が版固定され、担当者のある依頼回が始まります。',
    'Freeze is not signing, and requesting signatures is not approval. Each document class can use a different flow from Drawing. || Freezeは署名ではなく、署名依頼は承認ではありません。書類種類によりDrawingと異なるフローを使います。') +
  P('33.5 Return, reject, delegate and attach paper signatures || 33.5 差し戻し・却下・委任・紙署名添付', [
    'Use Return with a reason for corrections; use Reject only when authorized and appropriate to the actual decision. || 修正は理由付きReturn、却下は権限と実際の判断に応じたRejectを使います。',
    'Where Delegate is supported, select an eligible replacement, record a reason and verify the new assignee. Never use another person’s account to sign. || Delegate対応工程では適格な引継ぎ先と理由を設定し、新担当者を確認します。他人のアカウントで署名しないでください。',
    'For Signed on paper steps, store a scan of the actually signed paper in Project Documents. || Signed on paper工程では実際に署名された紙のスキャンをProject Documentsに保存します。',
    'Open the Paper step, choose the correct scan and signer information, then Attach signed scan. || Paper工程で正しいスキャンと署名者情報を選び、Attach signed scanします。',
    'Inspect step history and completion. For verification, open Signed Documents → Verify a code, enter the code and Verify. || 工程履歴と完了を確認します。検証はSigned Documents → Verify a codeでコードを入力し、Verifyします。'
  ], 'Decisions, delegation and paper evidence remain tied to the document round. || 判定、委任、紙の証拠が対象書類の回に紐づきます。',
    'Delegate is limited by flow; drawing named-signer rules still apply. An unsigned scan is not signing evidence. || 委任はフローで制限され、図面の指定署名者ルールは継続します。未署名のスキャンは署名証拠にはなりません。'))

C('reports', 'Reports: five operational report types || Reports：5種類の業務報告書', 'Reports → Report workspace || Reports → Report workspace', 'Preparers / reviewers / approvers || 作成者・審査者・承認者',
  T(['Type || 種類', 'Source || 元案件', 'Record || 記録内容'], [
    ['Installation || 設置', 'Project || Project', 'Hardware, software, commissioning checks and installation results. || ハード・ソフト、試運転確認、設置結果。'],
    ['UAT || 受入試験', 'Project || Project', 'Scenarios, test steps, expected/actual results, evidence and punchlist. || シナリオ、試験手順、期待・実測結果、証拠、残課題。'],
    ['Service || サービス', 'Project || Project', 'Symptoms, impact, cause, hardware/software repairs, downtime, backup, rollback and verification. || 症状、影響、原因、ハード・ソフト修正、停止時間、バックアップ、復旧、検証。'],
    ['Inspection || 点検', 'Inquiry or Project || InquiryまたはProject', 'Inspection points, targets, measured values, units, results and corrective actions. || 点検箇所、目標、測定値、単位、結果、是正。'],
    ['POC || 概念実証', 'Inquiry || Inquiry', 'Hypothesis, success criteria, baseline, trial method, results and limitations. || 仮説、成功基準、基準値、実験方法、結果、制約。']
  ]) +
  P('34.1 Create and complete a report || 34.1 報告書を作成・入力', [
    'Open Reports and choose a form/New report or a team template. || Reportsでフォーム・New reportまたはチームTemplateを選びます。',
    'Choose the correct Inquiry/Project and document language. Verify customer, End user, site, contact and work date. || 正しいInquiry・Projectと文書言語を選び、顧客、End user、現場、連絡先、作業日を確認します。',
    'Enter team, objective, type-specific content, summary, evidence references, pending actions, deliverables and remarks. || チーム、目的、種類別内容、概要、証拠参照、残アクション、成果物、備考を入力します。',
    'Add repeated rows for actual scenarios/steps or inspection points. Leave unperformed actual results and test outcomes blank. || 実際のシナリオ・手順・点検箇所に応じて行を追加します。未実施の実測・判定は空欄にします。',
    'In Team &amp; approvals, choose an optional reviewer and required approver, all distinct from the preparer and one another, then Save draft. || Team &amp; approvalsで任意のReviewerと必須Approverを指定し、作成者を含め別人であることを確認して下書き保存します。'
  ], 'The draft has the correct source, report type, language and approval team. || 下書きの元案件、種類、言語、承認チームが正しいことを確認します。',
    'Evidence fields store reference numbers/links, not image uploads. Store evidence in an accessible work location and reference it. || Evidence欄は番号・リンクを保存し、画像を直接アップロードする欄ではありません。審査者が開ける業務保存先に証拠を置いて参照します。') +
  P('34.2 Submit, review and approve || 34.2 提出・審査・承認', [
    'Check required/type-specific Content and preview the report. || 必須項目と種類別Contentを確認し、報告書をプレビューします。',
    'The preparer needs an Active signature. Read consent and Submit to sign this draft snapshot. || 作成者はActive署名が必要です。同意を読み、Submitでこの下書きスナップショットに署名します。',
    'The named reviewer performs the optional review step; then the named approver reads and signs approval. || 指定Reviewerが任意の審査工程を行い、その後指定Approverが内容を読んで承認署名します。',
    'For changes, reviewer/approver returns with a reason; the preparer creates the allowed new revision and corrects it. || 修正時は審査者・承認者が理由付きで差し戻し、作成者が許可された新版を作って修正します。',
    'Use History to verify the sequence and decisions. || Historyで順序と判定を確認します。'
  ], 'The Approved report contains content and internal signatures from the same revision. || Approved報告書の内容と社内署名が同じ版に属しています。',
    'Approved content cannot be directly edited; old signatures do not transfer to a new revision. If a previous signer has lost eligibility, start a revision and select currently eligible people before submitting. || 承認済み内容は直接編集できず、旧署名は新版へ移りません。旧署名者が権限を失った場合は新版で現在の適格者を選んで提出します。') +
  P('34.3 Print or export the correct report language || 34.3 正しい文書言語で印刷・出力', [
    'Open the report and verify its saved Document language and revision. || 報告書の保存済みDocument languageと版を確認します。',
    'Use Preview / Print and inspect headings, figures, dates and text. || Preview・Printで見出し、数値、日付、文章を確認します。',
    'Choose a printer or Save as PDF, and verify the output file before sharing. || プリンターまたはPDF保存を選び、共有前に出力を確認します。'
  ], 'The output matches the saved report revision and document language. || 保存済み報告書の版・文書言語に出力が一致します。',
    'Report document language is separate from application interface language; changing TH/EN/JP in the app does not rewrite an approved report. || 報告書の文書言語とアプリ表示言語は別です。アプリのTH・EN・JPを変えても承認済み報告書は書き換わりません。'))

C('report-templates', 'Report templates and customer acceptance || 報告書Templateと顧客確認', 'Reports → Team templates / Customer signing || Reports → Team templates / Customer signing', 'Preparers / approvers / customer representatives || 作成者・承認者・顧客代表',
  P('35.1 Create and use a team template || 35.1 チームTemplateを作成・使用', [
    'Create in Reports → Templates or open a report and Save as template. || Reports → Templatesで作成するか、報告書のSave as templateを使います。',
    'Name it and keep reusable objectives, test steps, expected results, inspection points and deliverables. || 名前を付け、再利用する目的、試験手順、期待結果、点検箇所、成果物を残します。',
    'Manually review and remove customer-specific wording from instructions before saving. || 保存前に案内文を確認し、顧客固有の文言を手動で削除します。',
    'Use template or choose it in New report, preview it and select current source work and approvers. || Use templateまたはNew reportで選び、プレビューして今回の元案件と承認者を指定します。',
    'Owners/authorized users can edit or Archive templates. Existing reports retain their own content and source-template version. || 責任者・権限者は編集・Archiveできます。既存報告書の内容と参照Template版は維持されます。'
  ], 'New reports reuse the structure without carrying old actual results or acceptance. || 旧案件の実測結果・確認を引き継がず、構成を再利用できます。',
    'Templates strip actual PASS/FAIL, site dates, participants, evidence, issues and signatures. Instructional free text still needs review. This is not Excel page-layout import. || Templateは実測PASS・FAIL、現場日付、参加者、証拠、問題、署名を除外しますが、自由入力の指示文は確認が必要です。Excelページレイアウトの取込ではありません。') +
  P('35.2 Create a customer acceptance link || 35.2 顧客確認リンクを作成', [
    'Open an Approved report → Customer signing. || Approved報告書のCustomer signingを開きます。',
    'The preparer or approver creates an expiring link and verifies revision/expiry. || 作成者または承認者が期限付きリンクを作り、版と有効期限を確認します。',
    'Copy and send the link to the responsible customer representative through the agreed channel; verify that the recipient can reach the app network/URL. || 合意した連絡経路で担当顧客代表へ送り、アプリのネットワーク・URLへ到達できることを確認します。',
    'The customer reads the report, enters name, position, company and date, gives consent, then acknowledges or draws a signature as offered. || 顧客は報告書を読み、氏名、役職、会社、日付、同意を入力して確認または描画署名します。',
    'The preparer checks Completed status and acceptance evidence. || 作成者がCompletedと確認証拠を確認します。'
  ], 'Customer acceptance is bound to the approved revision and is not retrospectively edited. || 顧客確認が承認版に紐づき、後から書き換えられません。',
    'Links are single-use. Creating a new link revokes the previous unused link. LAN Team Test links require network access. The entered representative identity is self-declared, not verified through the customer’s Microsoft account. || リンクは1回限りです。新リンク作成で未使用の旧リンクは無効になります。LANのTeam Testは到達可能なネットワークが必要です。代表者情報は本人入力であり、顧客Microsoftアカウントによる本人確認ではありません。') +
  P('35.3 Revoke links and void obsolete reports || 35.3 リンク撤回と報告書の無効化', [
    'When offered in Customer signing, use Revoke customer link to stop use of the existing link. || Customer signingで操作可能ならRevoke customer linkで旧リンクを撤回します。',
    'Authorized users may Void report with a reason after checking report number/revision. || 権限者は番号・版を確認し、理由付きVoid reportを実行できます。',
    'Verify status and History. For corrected output, use Create a new revision when allowed. || 状態とHistoryを確認します。修正版は許可されたCreate a new revisionを使います。',
    'During Review report, reviewers may select Apply my signature to the review when eligible and consenting. || Review reportでは、資格と同意がある審査者がApply my signature to the reviewを選べます。'
  ], 'Revoked links or void reports are explicit, with reasons and earlier evidence preserved. || 撤回・無効状態と理由が明確になり、過去の証拠が残ります。'))

C('analytics', 'Reports: analytics || Reports：分析レポート', 'Reports → View report analytics || Reports → View report analytics', 'Users with report and source-module access || レポート・元モジュール権限者',
  P('36.1 Read and export analytics || 36.1 分析を確認・出力', [
    'Open report analytics and choose a tab available to your account. || 分析レポートを開き、アカウントに表示されるタブを選びます。',
    'Set the offered filters, project or period and wait for complete loading. || フィルター、Project、期間を設定して読込完了を待ちます。',
    'Use Inventory Value for stock value, Supplier Performance for suppliers, PR Cycle Time for approval duration and Project Cost for project costs. || 在庫評価はInventory Value、仕入先はSupplier Performance、承認期間はPR Cycle Time、案件原価はProject Costを使います。',
    'Read the amount definitions and data period before comparing. Empty data calls for checking filters/access, not automatically assuming zero. || 比較前に金額の意味と対象期間を確認します。空欄はフィルター・権限を確認し、自動的に0と解釈しません。',
    'Use Export / Print where offered, then inspect the file/page and selected scope before sharing. || 提供されるExport・Printを使い、共有前にファイル・ページと対象条件を確認します。'
  ], 'The report matches the intended scope and traces to source documents. || 対象範囲が正しく、元書類まで追跡できます。',
    'This release has four analytics tabs subject to permissions, not the thirteen reports listed in an old prototype specification. || この版の分析は権限に応じた4タブで、旧試作仕様の13レポートとは異なります。'))

C('performance', 'KPI & Growth: self-review and development || KPI & Growth：自己評価と能力開発', 'KPI & Growth || KPI & Growth', 'Employees / managers in Engineering or Sales frameworks || 従業員・EngineeringまたはSalesの評価管理者',
  P('37.1 Complete your self-review || 37.1 自己評価を行う', [
    'Select your review cycle and check the Engineering or Sales framework assigned by your primary role. || 評価期間を選び、主役割に応じたEngineering・Salesの評価基準を確認します。',
    'Read Work Evidence from the cycle, inspect sources and choose evidence explaining your actual contribution. || 期間内のWork Evidenceと元データを読み、自分の実際の貢献を説明できる証拠を選びます。',
    'Enter whole-number ratings 1–5 for each area with evidence and summary. Ratings 1, 2 and 5 require specific evidence. || 各項目を整数1～5で評価し、証拠・概要を記入します。1・2・5には具体的証拠が必須です。',
    'Save incomplete Draft work and return to finish it before submitting. || 途中のDraftを保存し、提出前に不足を埋めます。',
    'Once all criteria/evidence are complete, submit Self review to Manager review and track state. || 全項目・証拠が揃ったらSelf reviewからManager reviewへ提出し、状態を追跡します。'
  ], 'Draft data persists and submission succeeds only with required content. || 下書きが保持され、必須内容を満たすと提出できます。',
    'An unrated area is a dash, not zero. Work Evidence supports decisions but does not assign the final human rating. || 未評価は「—」であり0ではありません。Work Evidenceは判断支援であり、最終評価を自動決定しません。') +
  P('37.2 Manager review and calibration || 37.2 管理者評価と調整', [
    'Open permitted employees in the cycle and check authority over their framework. || 期間内の許可された従業員を開き、その評価基準を管理できるか確認します。',
    'Read Self review and Work Evidence. Enter independent manager ratings; fields start blank rather than copying self-ratings. || 自己評価と証拠を読み、独立して管理者評価を入力します。初期値は空欄で、本人点数の自動コピーではありません。',
    'Save Draft during review, then submit to Calibration when complete. || 審査途中はDraft保存し、完成後Calibrationへ提出します。',
    'Record calibration conclusions and Complete assessment within your permission. Another manager must complete your own assessment. || 調整結果を記録し、権限内でComplete assessmentします。自分の評価完了は別の管理者が行います。',
    'Verify Completed. Closed cycles and completed assessments are read-only; employees see manager scores after completion. || Completedを確認します。閉鎖期間・完了評価は閲覧専用で、本人は完了後に管理者点数を見られます。'
  ], 'Final scores, conclusions and responsible reviewers are recorded. || 最終点数、結論、評価担当者が記録されます。') +
  T(['Engineering || 技術職', 'Weight || 比重', 'Sales || 営業職', 'Weight || 比重'], [
    ['Delivery reliability || 納期の信頼性', '35% || 35%', 'Pipeline &amp; conversion || 案件パイプライン・成約', '30% || 30%'],
    ['Engineering quality || 技術品質', '25% || 25%', 'Customer engagement || 顧客対応', '25% || 25%'],
    ['Technical contribution || 技術的貢献', '25% || 25%', 'Forecast discipline || 予測管理', '20% || 20%'],
    ['Ownership &amp; teamwork || 主体性・チームワーク', '15% || 15%', 'Commercial ownership || 商務責任', '15% || 15%'],
    ['— || —', '— || —', 'Handover &amp; teamwork || 引継ぎ・チームワーク', '10% || 10%']
  ]) + N('Estimate totals used as Sales KPI context are recorded costs, not sales or margin. Sparse evidence may produce no suggested rating. Support recognition does not automatically add KPI points. || Sales KPIの参考見積額は記録原価であり、売上・利益率ではありません。証拠不足では推奨点数が表示されない場合があります。Support感謝ポイントはKPIに自動加算されません。'))

C('support', 'Support Center: report and follow up || Support Center：問題報告と回答追跡', 'Top bar → Report a problem / Support Center || 上部バー → Report a problem / Support Center', 'All employees / category owners || 全従業員・分類担当者',
  P('38.1 Report a problem from your current screen || 38.1 使用中の画面から問題を報告', [
    'Select Report a problem in the top bar. The form preserves your source screen. || 上部のReport a problemを押すと元画面を保持したままフォームが開きます。',
    'Choose Application, equipment/network, data/documents, work/coordination or other category. || アプリ、機器・ネットワーク、データ・書類、業務・調整、その他から分類を選びます。',
    'Enter title, description and impact: work can continue, partially blocked or unable to continue. || 題名、詳細、影響（継続可能・一部支障・継続不能）を入力します。',
    'Add reproduction steps, expected behavior, location/equipment and necessary PNG/JPG/PDF evidence: up to 5 files per ticket, each at most 10 MB. || 再現手順、期待動作、場所・機器、必要なPNG・JPG・PDF証拠を添付します。1件最大5ファイル、各10 MB以下です。',
    'Submit, note the ticket number and open details. If the ticket saved but attachments failed, Retry remaining uploads in the same ticket. || 送信後に番号と詳細を確認します。受付保存後に添付が失敗した場合は、同じTicketでRetry remaining uploadsを使います。'
  ], 'The ticket number exists and successfully attached files can be inspected. || Ticket番号が発行され、成功した添付を確認できます。',
    'Attach evidence needed to resolve the problem. Check screenshots for passwords or access codes before submitting. || 解決に必要な証拠を添付し、送信前に画像へパスワード・アクセスコードが写っていないか確認します。') +
  P('38.2 Track replies and provide more information || 38.2 回答確認と追加情報提供', [
    'Open Support Center → My tickets, search number/title and filter status/category. || Support Center → My ticketsで番号・題名を検索し、状態・分類で絞ります。',
    'Read Conversation &amp; history and reply or add files within the same ticket. || Conversation &amp; historyを読み、同じTicketに返信・添付します。',
    'For Waiting for reporter, provide the requested information so the owner can continue. || Waiting for reporterなら要求情報を回答し、担当者が続行できるようにします。',
    'After Resolved, test the actual behavior and reply. If unresolved, include current steps and results. || Resolved後に実動作を確認して返信します。未解決なら最新の手順と結果を伝えます。',
    'Use permitted close/cancel actions when appropriate and supply required reasons. || 適切な場合に許可された完了・取消操作を使い、必要理由を記入します。'
  ], 'The same ticket retains the history and latest information. || 同じTicketに履歴と最新情報がまとまります。') +
  P('38.3 Take tickets and manage the queue || 38.3 受付担当と処理待ち管理', [
    'Open Support queue and filter Assigned to me or Unassigned in your categories. || Support queueで担当分類のAssigned to me・Unassignedを絞ります。',
    'Use Take this ticket for unassigned work. Admin uses Assign / categorize to change owner/category. || 未担当はTake this ticketで受け持ちます。AdminはAssign・categorizeで担当・分類を変更します。',
    'Update priority and actual status, for example Acknowledged → In progress → Waiting for reporter → Resolved → Closed, with reasons/solution. || 優先度と実状態を受付済み→対応中→報告者回答待ち→解決→完了などに更新し、理由・解決方法を記録します。',
    'Use Reply for reporter-visible messages; Internal note / Internal attachment is for support staff only. || 報告者向けはReply、担当者内の情報はInternal note・Internal attachmentを使います。',
    'Admin maintains category owners and separately grants recognition-award permission according to responsibility. || Adminは分類担当を管理し、担当に応じて感謝ポイント付与権限を別途設定します。'
  ], 'Tickets have owners and complete reply/status history. || Ticketに担当者と回答・状態履歴が揃います。',
    'Internal notes/files stay hidden from the reporter even if that reporter is also support staff. Notifications use the in-app bell; this module does not send email or Teams messages. || 内部メモ・ファイルは報告者がSupport担当でもその報告者には表示されません。通知はアプリのベルで、メール・Teams送信は行いません。') +
  P('38.4 Recognition for helpful reports || 38.4 有益な報告への感謝ポイント', [
    'Employees open Contribution history to see thank-you messages, criteria and accumulated points. || 従業員はContribution historyで感謝メッセージ、基準、累計を確認します。',
    'Authorized awarders review the ticket and choose a thank-you with 0 points or Useful +5. || 付与権限者が内容を確認し、0点の感謝またはUseful＋5を選びます。',
    'After Useful, Detailed +3 and Actionable +2 may be selected, up to 10 per ticket. || Useful選択後にDetailed＋3、Actionable＋2を追加でき、1件最大10点です。',
    'Enter the message and confirm. No self-awards or duplicates. Admin corrections need reasons, retain history and adjust only the difference. || メッセージを入力して確定します。自己付与・重複付与は禁止です。Admin修正は理由と履歴を残し、差分だけ調整します。'
  ], 'The reporter sees points and appreciation in their history. || 報告者の履歴に点数と感謝が表示されます。',
    'Recognition is separate from KPI, with no public leaderboard or reward redemption. Points exist only after an authorized decision. || KPIとは別で、公開ランキング・景品交換はありません。権限者が判断して初めて点数が発生します。'))

C('master', 'Master Data and engineering rates || マスターデータと技術原価単価', 'Master Data || Master Data', 'Master-data maintainers / authorized readers || マスター管理者・閲覧権限者',
  P('39.1 Maintain reference data || 39.1 共通マスターを管理', [
    'Select Customers, Suppliers, Employees, Inventory items, Engineering rates or User accounts in Master Data. || Master DataのCustomers、Suppliers、Employees、Inventory items、Engineering rates、User accountsから選びます。',
    'Search before adding; check duplicate codes, names and Active state. || 追加前に検索し、コード重複、名称、Active状態を確認します。',
    'Authorized editors enter category fields: supplier contacts; item code/unit/reorder point; or employee ID, department, position and supported account links. || 編集権限者が分類ごとの項目を入力します。仕入先連絡先、品目コード・単位・再発注点、社員番号・部署・役職・対応するアカウント関連などです。',
    'Save and search the record. If save succeeded but refresh failed, check for an existing record before adding again. || 保存後に検索します。保存成功・再読込失敗の場合は、再追加前に登録済みか確認します。',
    'In Employees, the <b>Waiting to sign in</b> panel lists people who signed in with TMT ID but are not in Employee Master. <b>Add as employee</b> fills in their name and the email they signed in with; add the employee number, department, position and start date, save, then ask them to sign in again. If it says the email is linked to another sign-in, they use the button they used before (Microsoft or LINE WORKS) or ask IT. || Employeesの<b>サインイン待ち</b>には、TMT IDでサインインしたがEmployee Masterに未登録の人が表示されます。<b>従業員として追加</b>で名前とサインインに使ったメールが入力されるので、社員番号・部署・役職・入社日を入れて保存し、もう一度サインインしてもらいます。別のサインインに紐付け済みと出た場合は、以前のボタン（MicrosoftまたはLINE WORKS）を使うか、ITに依頼します。',
    'The <b>Accounts not in Employee Master</b> panel lists accounts that can sign in but have no employee record, so they belong to no department (most were made as Admin by the first sign-in before 5 Oct 2026). <b>Add as employee</b> fills in the name and the same email; choose the department and save to link the account, then set the right role in User accounts, since adding an employee does not change the role. || <b>従業員マスター未登録のアカウント</b>には、サインインできるが従業員レコードがなく部署に属さないアカウントが表示されます（多くは2026年10月5日以前の初回サインインでAdminとして作成）。<b>従業員として追加</b>で名前と同じメールが入力されるので、部署を選んで保存するとアカウントが紐付きます。従業員の追加ではロールは変わらないため、User accountsで適切なロールに変更します。',
    'User accounts is a reference for company-provided accounts/roles; contact the account administrator when no edit action exists. || User accountsは会社設定のアカウント・役割の参照用です。編集操作がない場合はアカウント管理者へ依頼します。'
  ], 'Codes, names, units and relationships are correct for use in other modules. || 他のモジュールで使うコード、名称、単位、関連が正しく登録されています。') +
  P('39.2 Maintain engineering cost rates || 39.2 技術労務単価を管理', [
    'Open Engineering rates and inspect existing rates and effective dates. || Engineering ratesで既存単価と適用日を確認します。',
    'Authorized users add level, department or employee scope and hourly/daily Engineering and Installation rates as the form offers. || 権限者はレベル、部署または社員の範囲と、Engineering・Installationの時間・日単価を入力します。',
    'Check values and effective dates before saving, then search to verify. || 金額と適用日を確認して保存し、検索して確認します。',
    'Have estimators recheck related Man-hour and Validation. || 見積担当が関連Man-hourとValidationを再確認します。'
  ], 'Verified rates and their effective dates are available in the master. || 確認済み単価と適用日がマスターに表示されます。',
    'Master changes do not imply rewriting historical costs or approved revisions, especially historical rates imported from Excel. || マスター変更で過去原価・承認版が上書きされるとは限りません。特にExcel取込の過去単価に注意します。'))

C('visit-master', 'Visit Master Data: configure site work || Visit Master Data：現地業務の共通設定', 'Visit Master Data || Visit Master Data', 'Site Visit administrators || Site Visit管理者',
  T(['Tab || タブ', 'Action || 操作', 'Check after saving || 保存後の確認'], [
    ['Visit Types || 訪問種類', 'Add/edit code, TH/EN/JP names, standard duration, engineer count and related checklist. || コード、3言語名、標準時間、技術者数、関連チェックリストを追加・編集。', 'Names follow language and used codes are preserved. || 言語表示と使用済みコードの維持。'],
    ['Skills || スキル', 'Maintain code, multilingual names, discipline, order and Active. || コード、3言語名、分野、順序、Activeを管理。', 'Skills are selectable in requests and profiles. || 申請・プロフィールで選択可能。'],
    ['Checklist Templates || チェックリスト', 'Choose a template; maintain sections/questions, answer type, Required and Guidance, then save. || Templateを選び、分類・質問、回答種類、Required、Guidanceを設定して保存。', 'Required questions and guidance match the work type. || 必須質問・案内が業務種類と一致。'],
    ['SLA || SLA', 'Edit offered response/execution periods; check Default and Active before Save. || 回答・対応期間を編集し、Default・Activeを確認して保存。', 'Default policy and times match team rules. || 既定ルールと時間がチーム規定と一致。'],
    ['Engineer Skills || 技術者スキル', 'Select engineer, skill and proficiency; add/remove based on actual capability. || 技術者、スキル、習熟度を選び、実能力に基づき追加・削除。', 'Suggested engineers have suitable skills. || 推奨技術者のスキルが適切。'],
    ['Availability || 対応可能日時', 'Choose engineer, kind, start/end and reason; add/remove availability entries within permissions. || 技術者、種類、開始・終了、理由を設定し、権限内で日時情報を追加・削除。', 'Periods are correct and not duplicated. || 期間が正しく重複がない。']
  ]) + N('After master changes, reopen a relevant request/visit form to check behavior. Do not assume new templates rewrite old visit checklists or evidence. || 設定後は関連申請・訪問フォームで結果を確認します。新Templateで過去のチェックリスト・証拠が書き換わるとは考えないでください。'))

C('audit-settings', 'Audit Log and Settings || Audit LogとSettings', 'Audit Log / Settings || Audit Log / Settings', 'Authorized auditors / Admin || 監査閲覧権限者・Admin',
  P('41.1 Inspect audit events || 41.1 操作履歴を確認', [
    'Open Audit Log and use offered filters/search for document, user, module or action. || Audit Logで書類、ユーザー、モジュール、操作の検索・フィルターを使います。',
    'Read date, actor, action and available before/after data or reasons. || 日付、実施者、操作、変更前後情報、理由を確認します。',
    'Compare with the current source document and note reference/time for any correction request. || 元書類の現在状態と比較し、修正依頼に必要な参照・時間を控えます。'
  ], 'You can explain who did what to which record and when. || 誰がいつどのレコードに何をしたか説明できます。',
    'Audit history is read-only evidence, not an undo or delete screen. || 履歴は閲覧専用の証拠であり、削除・取消操作の画面ではありません。') +
  P('41.2 Use Settings when reporting an access problem || 41.2 Settingsでアクセス問題を確認', [
    'Open Settings and check Signed-in identity and Team Test/Production mode. || SettingsでSigned-in identityとTeam Test・Productionを確認します。',
    'Review Live connections, Business timezone and Permissions to describe the access issue. || Live connections、Business timezone、Permissionsを確認して問題を説明します。',
    'For account or system changes, send the relevant module and symptoms to the administrator through Support. || アカウント・システム変更が必要ならSupportで対象モジュールと症状を管理者へ伝えます。'
  ], 'Support receives the relevant account/environment context accurately. || 正しいアカウント・環境情報を担当者へ伝えられます。',
    'This Settings screen is read-only. It has no Save action for browser-side changes to connections, authentication or document numbering. || このSettingsは閲覧専用です。接続、認証、採番をブラウザーから変更するSave操作はありません。'))

C('troubleshooting', 'Troubleshooting when work is blocked || 作業できない場合の確認と対処', 'All modules || 全モジュール', 'All employees || 全従業員',
  T(['Symptom || 症状', 'Check and next action || 確認と次の操作'], [
    ['Cannot open the app || アプリを開けない', 'Check company URL/network, Team Test or Production and your account. LAN URLs require network access. Contact the administrator if unresolved. || 会社URL・ネットワーク、Team Test・Production、本人アカウントを確認します。LANには接続可能な経路が必要です。未解決なら管理者へ連絡。'],
    ['Menu or button missing || メニュー・ボタンがない', 'Expand menu groups; check My Profile permissions and project role. State or approval order may hide actions. || メニューを展開し、Profile権限とProject役割を確認。状態・承認順序でも操作が非表示になります。'],
    ['Document not found || 書類が見つからない', 'Clear filters, verify number/customer and pagination, then check project scope before creating anything new. || フィルター、番号・顧客、ページを確認し、新規作成前にProject範囲を確認。'],
    ['Save timed out || 保存がタイムアウト', 'Reopen or refresh to see whether the save already succeeded before retrying, to avoid duplicates. || 再試行前に開き直して保存済みか確認し、重複を防止。'],
    ['Conflict / another user changed data || 競合・他人の更新', 'Keep needed unsaved text, reload and reconcile. Repeat Preview or select the current revision for imports/mappings. || 未保存文を控え、再読込して照合。取込・紐付けはPreviewや現行版選択をやり直す。'],
    ['Cannot Submit / Approve || 提出・承認できない', 'Read Validation/Readiness and verify mandatory fields, owner, state, approval step and permission. || Validation・Readiness、必須項目、担当、状態、承認工程、権限を確認。'],
    ['Rate missing or price invalid || 単価なし・価格不正', 'Check department/level/cost type/effective date and supplier/price/price date in Estimate; contact the master maintainer. || 部署・レベル・原価種類・適用日、見積の仕入先・価格・価格日を確認し、マスター担当へ連絡。'],
    ['Task visible but not editable || Taskは見えるが更新不可', 'Check that you are the assignee, membership is Active and the current plan is accepted. Closed work is read-only. || 本人担当、Active所属、現計画受諾を確認。完了業務は閲覧専用。'],
    ['Workload shows Missing effort || 負荷に工数未設定と表示', 'Click the person, then Plan effort, or fix the dates and MD in that task’s plan. Missing data does not mean no workload. || その人を押してPlan effortで入力するか、計画のタスクで日付と人日を直します。不明は負荷なしではありません。'],
    ['Receipt did not increase usable stock || 入庫しても使用可能在庫が増えない', 'Check GRN Confirm and accepted versus quarantine quantities; compare the same item in Stock Balances. Ask the controller for ledger details. || GRN確定、合格・隔離数量、同じ品目のStock Balancesを確認。台帳詳細は管理者へ依頼。'],
    ['Cannot reserve or issue || 引当・払出できない', 'Check Released BOM, Available stock, other project reservations and prior/net issues, not only on-hand stock. || Released BOM、Available、他Project引当、既払出・純払出を確認し、手元数量だけで判断しない。'],
    ['Cannot sign / approver absent || 署名不可・承認者が出ない', 'Check Active specimen, your step, named approver and valid permission. Drawings need distinct member, lead engineer and manager on the correct project. || Active見本、自分の工程、指定承認者、権限を確認。図面は正しいProjectのMember・Lead・Managerが別人で必要。'],
    ['Cannot position a signature || 署名配置ができない', 'Use readable supported PDF/PNG/JPEG. Ask for an appropriate source if encrypted or externally digitally signed. || 対応する読取可能PDF・PNG・JPEGを使用。暗号化・外部電子署名付きは適切な原本を依頼。'],
    ['Customer cannot open the report link || 顧客がリンクを開けない', 'Check Approved status, expiry, prior use, replacement links and network reachability of the URL. || Approved、有効期限、使用済み、新リンクによる置換、ネットワーク到達性を確認。'],
    ['OCR stalled or names wrong || 名刺OCR停止・誤読', 'Read progress, cancel/retry a clearer image when allowed, or enter manually. Check every multilingual field before Save. || 進行表示を確認し、可能なら中止・鮮明画像で再試行、または手入力。保存前に多言語項目を全確認。'],
    ['Export/download not found || 出力・ダウンロードがない', 'Check Downloads and browser download/pop-up permissions. Retry and verify the document number in the file. || Downloadsとダウンロード・ポップアップ許可を確認。再試行後にファイルの書類番号を確認。'],
    ['Support ticket saved without all files || Support保存後に添付不足', 'Open the created ticket and Retry remaining uploads; do not create another ticket. || 発行済みTicketでRetry remaining uploadsを使い、重複Ticketを作らない。'],
    ['KPI work or ratings absent || KPI業務・評価がない', 'Check review cycle, account-to-employee mapping and actual period records. Ask Admin to correct mapping. Unrated is not zero. || 評価期間、アカウントと社員の紐付け、期間内実績を確認。誤紐付けは管理者へ。未評価は0ではありません。']
  ]) + H('<p><b>Include in a Support report:</b> module and document number; time; preceding steps; exact error; expected result; impact; relevant screenshots.</p> || <p><b>Supportへ伝える情報：</b>モジュール・書類番号、発生時刻、直前の手順、エラー文、期待結果、影響、関連画面の画像。</p>'))

C('reference', 'Glossary, states and handover checklist || 用語・状態・引継ぎチェック', 'Reference || 参考', 'All employees || 全従業員',
  T(['Term || 用語', 'Meaning || 意味'], [
    ['Inquiry / INQ || Inquiry / INQ', 'Customer inquiry or opportunity || 顧客案件・商談'],
    ['Estimate / EST || Estimate / EST', 'Internal cost estimate || 社内原価見積'],
    ['Revision || Revision', 'A changed version with separate history || 独立した履歴を持つ改訂版'],
    ['Project / PJ || Project / PJ', 'Project executed from an approved source || 承認元に基づく実行プロジェクト'],
    ['Owner / PIC || Owner / PIC', 'Person primarily responsible for a record or task || レコード・業務の主担当'],
    ['WBS || WBS', 'Hierarchical work breakdown || 階層的な作業分解'],
    ['Man-day / MD || Man-day / MD', 'One person working one day; an effort unit || 1人が1日作業する工数単位'],
    ['Man-hour || Man-hour', 'Person-hours used in work estimates || 見積に使う人時間'],
    ['Capacity || Capacity', 'Work availability set for planning || 計画用に設定する対応可能量'],
    ['Baseline || Baseline', 'Saved reference plan for comparisons || 比較用に保存した基準計画'],
    ['BOM || BOM', 'Project bill of materials || プロジェクト資材表'],
    ['PR || PR', 'Purchase requisition || 購買申請書'],
    ['PO || PO', 'Purchase order; a customer PO stored in a project has a separate context || 発注書。Project内の顧客POとは文脈が異なる'],
    ['GRN || GRN', 'Goods receipt note || 入庫記録'],
    ['MIR || MIR', 'Material issue request || 資材払出申請'],
    ['Ledger || Ledger', 'Movement history used to calculate stock || 在庫計算の基となる移動台帳'],
    ['Quarantine || Quarantine', 'Held goods not yet available for use || 使用可能になる前の隔離品'],
    ['Snapshot || Snapshot', 'Data frozen at a particular action || 特定操作時点で固定した情報'],
    ['SLA || SLA', 'Target response or execution time || 回答・対応の目標時間'],
    ['UAT / POC || UAT / POC', 'User acceptance testing / proof of concept || 受入試験・概念実証']
  ]) + T(['Common state || よく使う状態', 'Meaning in operation || 業務上の意味'], [
    ['Draft || Draft', 'Unsubmitted or unconfirmed draft || 未提出・未確定の下書き'],
    ['Submitted / Pending review || Submitted / Pending review', 'Sent to the next responsible step || 次の担当工程へ提出済み'],
    ['Revision Required / Returned || Revision Required / Returned', 'Read reasons, correct through the module workflow and resubmit || 理由を読み、モジュール手順で修正・再提出'],
    ['Approved || Approved', 'Approved for that document step; downstream processes may remain || 対象書類で承認済み。後工程の完了とは限らない'],
    ['Locked / Released || Locked / Released', 'Frozen for onward use; changes follow revision rules || 後工程参照用に固定。変更は改訂手順'],
    ['Done || Done', 'Work finished, possibly awaiting verification || 作業済み。検収待ちの場合あり'],
    ['Completed / Closed || Completed / Closed', 'Finished under that module’s criteria; check evidence before handover || モジュール条件を満たして完了。引継ぎ前に証拠を確認'],
    ['Cancelled / Superseded / Retired || Cancelled / Superseded / Retired', 'Cancelled / replaced by a newer revision / retired from a library; old history may remain necessary || 取消・新版に置換・廃止。旧履歴の保管は引き続き必要な場合あり']
  ]) + H('<h3>Before every handover or completion</h3><ul class="checklist"><li>Correct document, customer, project and revision.</li><li>Required data and evidence complete; save succeeded.</li><li>Quantities, units, dates and totals match actual facts.</li><li>Correct owner/approver and a clear next step.</li><li>Exported files open and recipients can access them.</li><li>Open actions have an owner and due date; do not close work to hide unfinished items.</li></ul> || <h3>引継ぎ・完了前の確認</h3><ul class="checklist"><li>書類番号、顧客、Project、版が正しい。</li><li>必須情報・証拠が揃い、保存に成功している。</li><li>数量、単位、日付、合計が実際と一致する。</li><li>責任者・承認者が正しく、次工程が明確。</li><li>出力ファイルが開き、受取人がアクセスできる。</li><li>残アクションに担当者と期限があり、未完を隠すために完了にしていない。</li></ul>') +
  N('Scope: current menus and user/subtab routes reviewed against source and documentation dated 19 September 2026. Screenshots captured on 6 September illustrate accessible Team Test screens; they do not certify every backend integration or approval workflow. Availability still depends on deployment and permissions. || 対象範囲は2026年9月19日のソース・資料で確認した現行メニューとユーザー・下位タブです。9月6日に撮影した実画面はアクセス可能なTeam Testの例であり、全連携・承認手順の動作保証ではありません。利用可否は導入環境と権限によります。'))
