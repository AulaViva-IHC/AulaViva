-- AulaViva · 05_cursos_ingles.sql
-- Título, resumen y descripción de los 30 cursos en inglés. Los nombres propios (Python, Figma, Excel…) no se traducen.
-- Ejecutar después de 04.
USE aulaviva;

-- TiDB Cloud no deja ubicar una columna AFTER otra que se agrega en el mismo ALTER: van en ALTER separados (mismo orden final).
ALTER TABLE cursos
  ADD COLUMN titulo_en VARCHAR(150) NULL AFTER titulo_qu,
  ADD COLUMN resumen_en VARCHAR(255) NULL AFTER descripcion_qu;
ALTER TABLE cursos ADD COLUMN descripcion_en TEXT NULL AFTER resumen_en;

UPDATE cursos SET titulo_en = 'Python from scratch', resumen_en = 'Learn to program in Python step by step, with exercises.', descripcion_en = 'From installation to conditionals and loops, with hands-on exercises in every topic.' WHERE id = 1;
UPDATE cursos SET titulo_en = 'Networking fundamentals', resumen_en = 'Understand how information travels across a network and the internet.', descripcion_en = 'Public and private IP, DNS, ports, the OSI model, switches, fiber optics and VLANs, with real examples.' WHERE id = 2;
UPDATE cursos SET titulo_en = 'Introduction to artificial intelligence', resumen_en = 'What machine learning is and how neural networks learn.', descripcion_en = 'From supervised learning to neural networks, natural language processing and large language models (LLMs).' WHERE id = 3;
UPDATE cursos SET titulo_en = 'HTML and CSS from scratch', resumen_en = 'Build your first web page with HTML and CSS.', descripcion_en = 'Tags, styles, colors, margins and Flexbox, ending with a complete responsive web page.' WHERE id = 4;
UPDATE cursos SET titulo_en = 'JavaScript for beginners', resumen_en = 'Bring your web pages to life with JavaScript.', descripcion_en = 'Functions, events, arrays, conditionals, loops and objects, with hands-on exercises in the browser.' WHERE id = 5;
UPDATE cursos SET titulo_en = 'Databases with MySQL', resumen_en = 'Create databases and query information with SQL.', descripcion_en = 'Installation, tables, inserting data, queries with WHERE and GROUP BY, and foreign keys.' WHERE id = 6;
UPDATE cursos SET titulo_en = 'Git and GitHub', resumen_en = 'Track versions of your code and publish it on GitHub.', descripcion_en = 'Installing and setting up Git, branches, GitHub Pages and good practices for your repositories.' WHERE id = 7;
UPDATE cursos SET titulo_en = 'Linux and the terminal', resumen_en = 'Master the GNU/Linux command line.', descripcion_en = 'Moving between directories, editing files, processes, searching, pipes and permissions.' WHERE id = 8;
UPDATE cursos SET titulo_en = 'Interface design with Figma', resumen_en = 'Design clear screens and prototypes in Figma.', descripcion_en = 'Interface, frames, typography, grids, Auto Layout, components, variants and prototyping.' WHERE id = 9;
UPDATE cursos SET titulo_en = 'Graphic design fundamentals', resumen_en = 'The principles that make a design work.', descripcion_en = 'Basic elements, images, composition, brand identity, typography and color theory.' WHERE id = 10;
UPDATE cursos SET titulo_en = 'Photoshop from scratch', resumen_en = 'Edit photos and create designs with hands-on exercises.', descripcion_en = 'Workspace, cutouts, the Pen tool, social media design, mockups, curves and retouching.' WHERE id = 11;
UPDATE cursos SET titulo_en = 'Illustrator from scratch', resumen_en = 'Create vector illustrations and logos.', descripcion_en = 'Pen, type, Pathfinder, distortion, guided Pen tool practice and illustration techniques.' WHERE id = 12;
UPDATE cursos SET titulo_en = 'Designing with Canva', resumen_en = 'Presentations, infographics and posts with no prior experience.', descripcion_en = 'Create your account, design presentations and infographics, and work from your computer or phone.' WHERE id = 13;
UPDATE cursos SET titulo_en = 'UX from scratch', resumen_en = 'Design products with the people who use them in mind.', descripcion_en = 'What UX and UI are, usability, user interviews, wireframes, UI principles and prototypes.' WHERE id = 14;
UPDATE cursos SET titulo_en = 'Video editing with DaVinci Resolve', resumen_en = 'Edit your videos with a free professional program.', descripcion_en = 'Timeline, clips, keyframes, titles, speed changes, Fusion and color correction.' WHERE id = 15;
UPDATE cursos SET titulo_en = 'Data analysis with Excel', resumen_en = 'Summarize and analyze data with pivot tables and dashboards.', descripcion_en = 'Pivot tables from scratch, grouping, filtering, calculated fields, and sales and inventory dashboards.' WHERE id = 16;
UPDATE cursos SET titulo_en = 'Excel basics', resumen_en = 'Essential Excel formulas, charts and functions.', descripcion_en = 'Formulas, charts, the IF function, VLOOKUP, conditional formatting, data validation and pivot tables.' WHERE id = 17;
UPDATE cursos SET titulo_en = 'Power BI from scratch', resumen_en = 'Turn data into interactive reports.', descripcion_en = 'First steps, Power Query, star schema, DAX and complete dashboards.' WHERE id = 18;
UPDATE cursos SET titulo_en = 'Digital marketing', resumen_en = 'Plan and launch your first digital campaigns.', descripcion_en = 'Inbound and outbound, campaign planning, SEO, Facebook Ads, landing pages and email marketing.' WHERE id = 19;
UPDATE cursos SET titulo_en = 'Entrepreneurship and the Canvas model', resumen_en = 'Design and validate your business model with Lean Canvas.', descripcion_en = 'Lean Canvas step by step, validating hypotheses, planning and pitching your project.' WHERE id = 20;
UPDATE cursos SET titulo_en = 'Personal finance', resumen_en = 'Organize your money, get out of debt and avoid scams.', descripcion_en = 'Financial habits, budgeting, credit cards, debt, insurance and fraud prevention.' WHERE id = 21;
UPDATE cursos SET titulo_en = 'Basic accounting', resumen_en = 'Read and understand the financial statements of a business.', descripcion_en = 'Accounts, balance sheet, income statement, financial ratios, analysis and journal entries.' WHERE id = 22;
UPDATE cursos SET titulo_en = 'Scrum and agile methods', resumen_en = 'Organize team projects with Scrum.', descripcion_en = 'Agility, artifacts, roles, sprints, the daily, the review, the retrospective and refinement.' WHERE id = 23;
UPDATE cursos SET titulo_en = 'Effective communication', resumen_en = 'Express yourself clearly and listen better.', descripcion_en = 'Elements and styles of communication, assertiveness, barriers, arguing your point, active listening and body language.' WHERE id = 24;
UPDATE cursos SET titulo_en = 'Public speaking', resumen_en = 'Speak in public with confidence.', descripcion_en = 'Speech structure, how to open and close, voice, body language and presentations.' WHERE id = 25;
UPDATE cursos SET titulo_en = 'Leadership', resumen_en = 'Develop the skills of a good leader.', descripcion_en = 'Leadership theories and styles, a leader''s traits, decision making and team management.' WHERE id = 26;
UPDATE cursos SET titulo_en = 'Teamwork', resumen_en = 'Build and coach high-performing teams.', descripcion_en = 'Groups and teams, team stages, high-performing teams, trust, groupthink and team coaching.' WHERE id = 27;
UPDATE cursos SET titulo_en = 'Time management', resumen_en = 'Prioritize, focus and get more done.', descripcion_en = 'The Eisenhower matrix, SMART goals, to-do lists, distractions and work-life balance.' WHERE id = 28;
UPDATE cursos SET titulo_en = 'Emotional intelligence', resumen_en = 'Recognize and manage your emotions.', descripcion_en = 'Emotional intelligence models, self-awareness, stress, resilience, empathy and conflict resolution.' WHERE id = 29;
UPDATE cursos SET titulo_en = 'Writing and spelling (Spanish)', resumen_en = 'Write without mistakes following the RAE rules.', descripcion_en = 'Capital letters, letter usage, syllables, accent marks and punctuation.' WHERE id = 30;

-- Comprobación: SELECT COUNT(*) FROM cursos WHERE titulo_en IS NOT NULL;  -- 30
