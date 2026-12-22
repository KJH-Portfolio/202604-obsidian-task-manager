// src/i18n.ts
var translations = {
  // ----------------------------------------------------
  // Settings Tab Headers
  // ----------------------------------------------------
  settings_header_general: { en: "General Settings", ko: "\uC77C\uBC18 \uC124\uC815" },
  settings_header_paths: { en: "1. Path Settings", ko: "1. \uACBD\uB85C \uC124\uC815" },
  settings_header_helper_para: { en: "2. Knowledge Management System Setup Helper (PARA & Zettelkasten)", ko: "2. \uC9C0\uC2DD \uAD00\uB9AC \uC2DC\uC2A4\uD15C \uAD6C\uCD95 \uD5EC\uD37C (PARA & \uC81C\uD154\uCE74\uC2A4\uD150)" },
  settings_header_helper_file: { en: "3. Default Environment & File Creation Helper", ko: "3. \uAE30\uBCF8 \uD658\uACBD \uBC0F \uD30C\uC77C \uC0DD\uC131 \uD5EC\uD37C" },
  settings_header_custom_templates: { en: "4. Custom Template Settings", ko: "4. \uCEE4\uC2A4\uD140 \uB178\uD2B8 \uD15C\uD50C\uB9BF \uBCF8\uBB38 \uC815\uC758" },
  settings_header_danger_zone: { en: "5. Danger Zone", ko: "5. \uC124\uC815 \uCD08\uAE30\uD654" },
  settings_header_support: { en: "6. Support & Feedback", ko: "6. \uC9C0\uC6D0 \uBC0F \uD53C\uB4DC\uBC31" },
  // ----------------------------------------------------
  // General Settings
  // ----------------------------------------------------
  settings_language_name: { en: "Language (\uC5B8\uC5B4)", ko: "\uC5B8\uC5B4 (Language)" },
  settings_language_desc: { en: "Choose plugin default language. / \uD50C\uB7EC\uADF8\uC778 \uAE30\uBCF8 \uC5B8\uC5B4\uB97C \uC120\uD0DD\uD569\uB2C8\uB2E4.", ko: "\uD50C\uB7EC\uADF8\uC778 \uAE30\uBCF8 \uC5B8\uC5B4\uB97C \uC120\uD0DD\uD569\uB2C8\uB2E4. / Choose plugin default language." },
  // ----------------------------------------------------
  // Path Settings
  // ----------------------------------------------------
  settings_projects_folder_name: { en: "Projects Folder Path", ko: "\uD504\uB85C\uC81D\uD2B8 \uD3F4\uB354 \uACBD\uB85C" },
  settings_projects_folder_desc: { en: "Specify the folder path where project plan notes are stored.", ko: "\uD504\uB85C\uC81D\uD2B8 \uACC4\uD68D\uC11C \uB178\uD2B8\uB4E4\uC774 \uBCF4\uAD00\uB420 \uD3F4\uB354 \uACBD\uB85C\uB97C \uC9C0\uC815\uD558\uC138\uC694." },
  settings_main_schedule_name: { en: "Main Schedule Note Path", ko: "\uBA54\uC778 \uC2A4\uCF00\uC904 \uB178\uD2B8 \uACBD\uB85C" },
  settings_main_schedule_desc: { en: "Specify the daily schedule file path containing routines and the integrated dashboard.", ko: "\uB8E8\uD2F4\uACFC \uD1B5\uD569 \uB300\uC2DC\uBCF4\uB4DC\uAC00 \uB4E4\uC5B4\uAC04 \uC77C\uC77C \uC2A4\uCF00\uC904 \uD30C\uC77C \uACBD\uB85C\uB97C \uC9C0\uC815\uD558\uC138\uC694." },
  settings_archive_folder_name: { en: "Archive Root Folder Path", ko: "\uC544\uCE74\uC774\uBE0C \uB8E8\uD2B8 \uD3F4\uB354 \uACBD\uB85C" },
  settings_archive_folder_desc: { en: "Specify the archive folder path where weekly/monthly stats and journal notes will be automatically created and accumulated.", ko: "\uC8FC\uAC04/\uC6D4\uAC04 \uD1B5\uACC4 \uBC0F \uC77C\uC9C0 \uB178\uD2B8\uAC00 \uC790\uB3D9 \uC0DD\uC131\uB418\uACE0 \uB204\uC801\uB420 \uC544\uCE74\uC774\uBE0C \uD3F4\uB354 \uACBD\uB85C\uB97C \uC9C0\uC815\uD558\uC138\uC694." },
  settings_fleeting_memo_name: { en: "Fleeting Memo File Path", ko: "\uC784\uC2DC \uBA54\uBAA8 \uD30C\uC77C \uACBD\uB85C" },
  settings_fleeting_memo_desc: { en: "Specify the fleeting memo markdown file path that will be created and opened when clicking the \u{1F4CB} button in the main schedule.", ko: "\uBA54\uC778 \uC2A4\uCF00\uC904\uC758 \u{1F4CB} \uBC84\uD2BC \uD074\uB9AD \uC2DC \uC0DD\uC131\uB418\uACE0 \uC5F4\uB9B4 \uC784\uC2DC \uBA54\uBAA8 \uB9C8\uD06C\uB2E4\uC6B4 \uD30C\uC77C \uACBD\uB85C\uB97C \uC9C0\uC815\uD558\uC138\uC694." },
  settings_templates_folder_name: { en: "Templates Folder Path", ko: "\uD15C\uD50C\uB9BF \uD3F4\uB354 \uACBD\uB85C" },
  settings_templates_folder_desc: { en: "Specify the folder path where the default template notes for the plugin (Daily Schedule, Project Plan) will be saved.", ko: "\uD50C\uB7EC\uADF8\uC778\uC6A9 \uAE30\uBCF8 \uD15C\uD50C\uB9BF \uB178\uD2B8(\uB370\uC77C\uB9AC \uC2A4\uCF00\uC904, \uD504\uB85C\uC81D\uD2B8 \uACC4\uD68D\uC11C)\uAC00 \uBCF4\uC874\uB420 \uD3F4\uB354 \uACBD\uB85C\uB97C \uC9C0\uC815\uD558\uC138\uC694." },
  settings_midnight_offset_name: { en: "Midnight Offset Hour", ko: "\uC790\uC815 \uBCF4\uC815 \uAE30\uC900 \uC2DC\uAC04" },
  settings_midnight_offset_desc: { en: "Specify the hour until which morning executions are treated as records of the previous day. (0-12 hours)", ko: "\uC0C8\uBCBD \uBA87 \uC2DC \uC774\uC804\uAE4C\uC9C0\uC758 \uB9C8\uAC10 \uC2E4\uD589\uC744 \uC804\uB0A0 \uB0A0\uC9DC\uC758 \uAE30\uB85D\uC73C\uB85C \uCDE8\uAE09\uD560\uC9C0 \uC9C0\uC815\uD569\uB2C8\uB2E4. (0~12\uC2DC)" },
  // ----------------------------------------------------
  // Knowledge Management System Setup Helper
  // ----------------------------------------------------
  settings_para_create_name: { en: "Create PARA Structure", ko: "PARA \uAD6C\uC870 \uC0DD\uC131" },
  settings_para_create_desc: { en: "Automatically creates the PARA Knowledge Management System structure (0. Inbox, 1. Project, 2. Area, 3. Resource, 4. Archive, 10.File) and manuals for each folder at the vault root.", ko: "\uBCF4\uAD00\uC18C \uB8E8\uD2B8\uC5D0 PARA \uC9C0\uC2DD \uAD00\uB9AC \uC2DC\uC2A4\uD15C(0. Inbox, 1. Project, 2. Area, 3. Resource, 4. Archive, 10.File) \uAD6C\uC870\uC640 \uD3F4\uB354\uBCC4 \uC124\uBA85\uC11C\uB97C \uC790\uB3D9 \uC0DD\uC131\uD569\uB2C8\uB2E4." },
  settings_para_create_btn: { en: "Create PARA Structure", ko: "PARA \uAD6C\uC870 \uC0DD\uC131" },
  confirm_para_create: { en: "Are you sure you want to create the PARA folder structure at the vault root?\\n(Existing folders will be safely skipped.)", ko: "\uC815\uB9D0 PARA \uC9C0\uC2DD \uAD00\uB9AC \uD3F4\uB354 \uAD6C\uC870\uB97C \uBCF4\uAD00\uC18C \uCD5C\uC0C1\uB2E8\uC5D0 \uC77C\uAD04 \uC0DD\uC131\uD558\uC2DC\uACA0\uC2B5\uB2C8\uAE4C?\\n(\uC774\uBBF8 \uC874\uC7AC\uD558\uB294 \uD3F4\uB354\uB294 \uC548\uC804\uD558\uAC8C \uAC74\uB108\uB701\uB2C8\uB2E4.)" },
  notice_para_created: { en: "\u2705 Created {count} new PARA system folders/manuals!", ko: "\u2705 PARA \uC2DC\uC2A4\uD15C \uD3F4\uB354/\uC124\uBA85\uC11C {count}\uAC1C\uAC00 \uC2E0\uADDC \uC0DD\uC131\uB418\uC5C8\uC2B5\uB2C8\uB2E4!" },
  notice_para_exists: { en: "\u2705 Skipped file creation because all PARA structures already exist.", ko: "\u2705 \uC774\uBBF8 \uBAA8\uB4E0 PARA \uAD6C\uC870\uAC00 \uC874\uC7AC\uD558\uC5EC \uD30C\uC77C \uC0DD\uC131\uC744 \uAC74\uB108\uB6F0\uC5C8\uC2B5\uB2C8\uB2E4." },
  notice_para_error: { en: "\u{1F6A8} An error occurred while creating the PARA system structure.", ko: "\u{1F6A8} PARA \uC2DC\uC2A4\uD15C \uAD6C\uC870 \uC0DD\uC131 \uC911 \uC624\uB958\uAC00 \uBC1C\uC0DD\uD588\uC2B5\uB2C8\uB2E4." },
  settings_zettel_create_name: { en: "Create Zettelkasten Structure", ko: "\uC81C\uD154\uCE74\uC2A4\uD150 \uAD6C\uC870 \uC0DD\uC131" },
  settings_zettel_create_desc: { en: "Automatically creates the Zettelkasten system structure (5. Zettelkasten and subfolders Fleeting, Literature, Permanent) and manuals for each folder at the vault root.", ko: "\uBCF4\uAD00\uC18C \uB8E8\uD2B8\uC5D0 \uC81C\uD154\uCE74\uC2A4\uD150 \uC9C0\uC2DD \uAD00\uB9AC \uC2DC\uC2A4\uD15C(5. Zettelkasten \uBC0F \uD558\uC704 Fleeting, Literature, Permanent \uD3F4\uB354) \uAD6C\uC870\uC640 \uD3F4\uB354\uBCC4 \uC124\uBA85\uC11C\uB97C \uC790\uB3D9 \uC0DD\uC131\uD569\uB2C8\uB2E4." },
  settings_zettel_create_btn: { en: "Create Zettelkasten Structure", ko: "\uC81C\uD154\uCE74\uC2A4\uD150 \uAD6C\uC870 \uC0DD\uC131" },
  confirm_zettel_create: { en: "Are you sure you want to create the Zettelkasten folder structure at the vault root?\\n(Existing folders will be safely skipped.)", ko: "\uC815\uB9D0 \uC81C\uD154\uCE74\uC2A4\uD150 \uC9C0\uC2DD \uAD00\uB9AC \uD3F4\uB354 \uAD6C\uC870\uB97C \uBCF4\uAD00\uC18C \uCD5C\uC0C1\uB2E8\uC5D0 \uC77C\uAD04 \uC0DD\uC131\uD558\uC2DC\uACA0\uC2B5\uB2C8\uAE4C?\\n(\uC774\uBBF8 \uC874\uC7AC\uD558\uB294 \uD3F4\uB354\uB294 \uC548\uC804\uD558\uAC8C \uAC74\uB108\uB701\uB2C8\uB2E4.)" },
  notice_zettel_created: { en: "\u2705 Created {count} new Zettelkasten folders/manuals!", ko: "\u2705 \uC81C\uD154\uCE74\uC2A4\uD150 \uD3F4\uB354/\uC124\uBA85\uC11C {count}\uAC1C\uAC00 \uC2E0\uADDC \uC0DD\uC131\uB418\uC5C8\uC2B5\uB2C8\uB2E4!" },
  notice_zettel_exists: { en: "\u2705 Skipped file creation because all Zettelkasten structures already exist.", ko: "\u2705 \uC774\uBBF8 \uBAA8\uB4E0 \uC81C\uD154\uCE74\uC2A4\uD150 \uAD6C\uC870\uAC00 \uC874\uC7AC\uD558\uC5EC \uD30C\uC77C \uC0DD\uC131\uC744 \uAC74\uB108\uB6F0\uC5C8\uC2B5\uB2C8\uB2E4." },
  notice_zettel_error: { en: "\u{1F6A8} An error occurred while creating the Zettelkasten structure.", ko: "\u{1F6A8} \uC81C\uD154\uCE74\uC2A4\uD150 \uAD6C\uC870 \uC0DD\uC131 \uC911 \uC624\uB958\uAC00 \uBC1C\uC0DD\uD588\uC2B5\uB2C8\uB2E4." },
  // ----------------------------------------------------
  // Default Environment & File Creation Helper
  // ----------------------------------------------------
  settings_template_create_name: { en: "Create Project Plan Template", ko: "\uD504\uB85C\uC81D\uD2B8 \uACC4\uD68D\uC11C \uD15C\uD50C\uB9BF \uC0DD\uC131" },
  settings_template_create_desc: { en: "Automatically creates a default Project Plan template note after receiving the desired vault folder path.", ko: "\uC6D0\uD558\uB294 \uBCF4\uAD00\uC18C \uB0B4 \uD3F4\uB354 \uACBD\uB85C\uB97C \uC785\uB825\uBC1B\uC544 \uD50C\uB7EC\uADF8\uC778\uC6A9 \uD504\uB85C\uC81D\uD2B8 \uACC4\uD68D\uC11C \uAE30\uBCF8 \uC591\uC2DD\uC744 \uC790\uB3D9\uC73C\uB85C \uC0DD\uC131\uD569\uB2C8\uB2E4." },
  settings_template_create_btn: { en: "Create Project Plan Template", ko: "\uD504\uB85C\uC81D\uD2B8 \uACC4\uD68D\uC11C \uD15C\uD50C\uB9BF \uC0DD\uC131" },
  notice_template_created: { en: "\u2705 Default template files created under {resultPath}!", ko: "\u2705 {resultPath} \uD558\uC704\uC5D0 \uAE30\uBCF8 \uD15C\uD50C\uB9BF \uD30C\uC77C\uB4E4\uC774 \uC0DD\uC131\uB418\uC5C8\uC2B5\uB2C8\uB2E4!" },
  notice_template_error: { en: "\u{1F6A8} An error occurred while creating templates.", ko: "\u{1F6A8} \uD15C\uD50C\uB9BF \uD30C\uC77C \uC0DD\uC131 \uC911 \uC624\uB958\uAC00 \uBC1C\uC0DD\uD588\uC2B5\uB2C8\uB2E4." },
  settings_schedule_create_name: { en: "Create Schedule Management Note", ko: "\uC2A4\uCF00\uC904 \uAD00\uB9AC \uB178\uD2B8 \uC0DD\uC131" },
  settings_schedule_create_desc: { en: "Instantly creates the permanent Schedule Management note based on the 'Main Schedule Note Path'.", ko: "\uC124\uC815\uB41C '\uBA54\uC778 \uC2A4\uCF00\uC904 \uB178\uD2B8 \uACBD\uB85C'\uB97C \uAC10\uC9C0\uD558\uC5EC \uAD00\uC81C\uD0D1 \uC5ED\uD560\uC758 \uC601\uAD6C \uC2A4\uCF00\uC904 \uB178\uD2B8\uB97C \uC989\uC2DC \uC0DD\uC131\uD569\uB2C8\uB2E4." },
  settings_schedule_create_btn: { en: "Run Schedule Creation", ko: "\uC2A4\uCF00\uC904 \uC0DD\uC131 \uC2E4\uD589" },
  notice_schedule_created: { en: "\u2705 Schedule Management note created!", ko: "\u2705 \uC2A4\uCF00\uC904 \uAD00\uB9AC \uB178\uD2B8\uAC00 \uC0DD\uC131\uB418\uC5C8\uC2B5\uB2C8\uB2E4!" },
  // ----------------------------------------------------
  // Custom Template Settings
  // ----------------------------------------------------
  settings_custom_daily_name: { en: "Custom Daily Schedule Template", ko: "\uCEE4\uC2A4\uD140 \uB370\uC77C\uB9AC \uC2A4\uCF00\uC904 \uD15C\uD50C\uB9BF" },
  settings_custom_daily_desc: { en: "Write your own daily schedule note content to use instead of the default template. (Leave empty to use default)", ko: "\uB370\uC77C\uB9AC \uC2A4\uCF00\uC904 \uB178\uD2B8 \uC0DD\uC131 \uC2DC \uD65C\uC6A9\uB420 \uCEE4\uC2A4\uD140 \uBCF8\uBB38 \uC591\uC2DD\uC744 \uC785\uB825\uD558\uC138\uC694 (\uBE44\uC6CC\uB450\uBA74 \uAE30\uBCF8 \uB0B4\uC7A5 \uC591\uC2DD \uC0AC\uC6A9)." },
  settings_custom_daily_placeholder: { en: "You can use placeholders like {{date}}, {{time}}, {{currentDay}}.", ko: "{{date}}, {{time}}, {{currentDay}} \uB4F1\uC758 \uD50C\uB808\uC774\uC2A4\uD640\uB354\uB97C \uC0AC\uC6A9\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4." },
  settings_custom_project_name: { en: "Custom Project Note Template", ko: "\uCEE4\uC2A4\uD140 \uD504\uB85C\uC81D\uD2B8 \uB178\uD2B8 \uD15C\uD50C\uB9BF" },
  settings_custom_project_desc: { en: "Write your own project note content to use instead of the default template. (Leave empty to use default)", ko: "\uC2E0\uADDC \uD504\uB85C\uC81D\uD2B8 \uB178\uD2B8 \uC0DD\uC131 \uC2DC \uD65C\uC6A9\uB420 \uCEE4\uC2A4\uD140 \uBCF8\uBB38 \uC591\uC2DD\uC744 \uC785\uB825\uD558\uC138\uC694 (\uBE44\uC6CC\uB450\uBA74 \uAE30\uBCF8 \uB0B4\uC7A5 \uC591\uC2DD \uC0AC\uC6A9)." },
  settings_custom_project_placeholder: { en: "You can use placeholders like {{projectName}}.", ko: "{{projectName}} \uB4F1\uC758 \uD50C\uB808\uC774\uC2A4\uD640\uB354\uB97C \uC0AC\uC6A9\uD560 \uC218 \uC788\uC2B5\uB2C8\uB2E4." },
  // ----------------------------------------------------
  // Danger Zone
  // ----------------------------------------------------
  settings_reset_name: { en: "Reset Plugin Settings", ko: "\uC124\uC815\uAC12 \uCD08\uAE30\uD654" },
  settings_reset_desc: { en: "Reset all plugin settings and custom templates to default. Warning: This cannot be undone!", ko: "\uD50C\uB7EC\uADF8\uC778\uC758 \uBAA8\uB4E0 \uC124\uC815\uC744 \uAE30\uBCF8\uAC12\uC73C\uB85C \uB418\uB3CC\uB9BD\uB2C8\uB2E4. (\uC8FC\uC758: \uAE30\uC874 \uC124\uC815 \uC815\uBCF4\uAC00 \uC18C\uC2E4\uB418\uBA70, \uB418\uB3CC\uB9B4 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4.)" },
  settings_reset_btn: { en: "Run Reset", ko: "\uCD08\uAE30\uD654 \uC2E4\uD589" },
  confirm_reset: { en: "Are you sure you want to reset all settings to default?", ko: "\uC815\uB9D0\uB85C \uBAA8\uB4E0 \uC124\uC815\uAC12\uC744 \uCD08\uAE30 \uC0C1\uD0DC\uB85C \uB418\uB3CC\uB9AC\uC2DC\uACA0\uC2B5\uB2C8\uAE4C?" },
  notice_reset_complete: { en: "\u2705 All settings have been reset!", ko: "\u2705 \uBAA8\uB4E0 \uC124\uC815\uAC12\uC774 \uCD08\uAE30\uD654\uB418\uC5C8\uC2B5\uB2C8\uB2E4!" },
  // ----------------------------------------------------
  // Support & Feedback
  // ----------------------------------------------------
  settings_support_name: { en: "Bug Reports & Feature Requests", ko: "\uBC84\uADF8 \uC81C\uBCF4 \uBC0F \uAE30\uB2A5 \uC81C\uC548" },
  settings_support_desc: { en: "If you encounter any issues or need new features, please let us know via GitHub issues.", ko: "\uD50C\uB7EC\uADF8\uC778 \uC0AC\uC6A9 \uC911 \uBB38\uC81C\uAC00 \uBC1C\uC0DD\uD588\uAC70\uB098 \uC0C8\uB85C\uC6B4 \uAE30\uB2A5\uC774 \uD544\uC694\uD558\uB2E4\uBA74 GitHub \uC774\uC288\uB97C \uD1B5\uD574 \uC54C\uB824\uC8FC\uC138\uC694." },
  settings_support_btn: { en: "Go to GitHub Issues", ko: "GitHub \uC774\uC288\uB85C \uC774\uB3D9" },
  settings_notice_toggle_name: { en: "Recent Updates & Developer Comments", ko: "\uCD5C\uADFC \uC5C5\uB370\uC774\uD2B8 \uBC0F \uAC1C\uBC1C\uC790 \uCF54\uBA58\uD2B8" },
  settings_notice_toggle_desc: { en: "Check the latest plugin changes and messages from the developer.", ko: "\uD50C\uB7EC\uADF8\uC778\uC758 \uCD5C\uC2E0 \uBCC0\uACBD \uC0AC\uD56D \uBC0F \uAC1C\uBC1C\uC790\uC758 \uBA54\uC2DC\uC9C0\uB97C \uD655\uC778\uD569\uB2C8\uB2E4." },
  settings_notice_update_title: { en: "\u2728 Recent Updates", ko: "\u2728 \uCD5C\uADFC \uC5C5\uB370\uC774\uD2B8" },
  settings_notice_update_content: { en: "- The plugin is continuously being improved and developed.\n- Testing English version support in settings.", ko: "- \uD604\uC7AC \uC9C0\uC18D\uC801\uC73C\uB85C \uAE30\uB2A5 \uAC1C\uC120 \uBC0F \uAC1C\uBC1C\uC774 \uC9C4\uD589 \uC911\uC778 \uB2E8\uACC4\uC785\uB2C8\uB2E4.\n- \uD604\uC7AC \uC124\uC815\uCC3D \uBC0F \uD15C\uD50C\uB9BF\uC758 \uC601\uC5B4 \uBC84\uC804(English Version) \uC9C0\uC6D0\uC744 \uD14C\uC2A4\uD2B8 \uC911\uC785\uB2C8\uB2E4." },
  settings_notice_dev_title: { en: "\u{1F4AC} Developer Comments", ko: "\u{1F4AC} \uAC1C\uBC1C\uC790 \uCF54\uBA58\uD2B8" },
  settings_notice_dev_content: { en: "Thank you for using MyWorld Task Manager! Feel free to leave feedback on GitHub.", ko: "MyWorld Task Manager\uB97C \uC0AC\uC6A9\uD574 \uC8FC\uC154\uC11C \uAC10\uC0AC\uD569\uB2C8\uB2E4! \uBC84\uADF8\uB098 \uD53C\uB4DC\uBC31\uC740 \uC5B8\uC81C\uB4E0 GitHub\uC5D0 \uB0A8\uACA8\uC8FC\uC138\uC694." },
  btn_show_content: { en: "Show Content", ko: "\uB0B4\uC6A9 \uBCF4\uAE30" },
  btn_hide_content: { en: "Hide Content", ko: "\uB0B4\uC6A9 \uC228\uAE30\uAE30" },
  // ----------------------------------------------------
  // Modals & Startup
  // ----------------------------------------------------
  modal_template_path_title: { en: "Specify Template Note Location", ko: "\uD15C\uD50C\uB9BF \uB178\uD2B8 \uC0DD\uC131 \uC704\uCE58 \uC9C0\uC815" },
  modal_template_path_desc: { en: "Enter the relative path (from Vault) of the folder to create default templates (Daily Schedule, Project Plan). (e.g. 3. Resource/01.Templates)\\nIf the folder doesn't exist, it will be created.", ko: "\uAE30\uBCF8 \uD15C\uD50C\uB9BF \uB178\uD2B8(\uB370\uC77C\uB9AC \uC2A4\uCF00\uC904, \uD504\uB85C\uC81D\uD2B8 \uACC4\uD68D\uC11C)\uB97C \uC0DD\uC131\uD560 \uD3F4\uB354\uC758 \uBCF4\uAD00\uC18C(Vault) \uAE30\uC900 \uC0C1\uB300 \uACBD\uB85C\uB97C \uC785\uB825\uD558\uC138\uC694. (\uC608: 3. Resource/01.Templates)\\n\uD3F4\uB354\uAC00 \uC5C6\uB294 \uACBD\uC6B0 \uC790\uB3D9\uC73C\uB85C \uC0DD\uC131\uB429\uB2C8\uB2E4." },
  modal_template_path_label: { en: "Creation Folder Path", ko: "\uC0DD\uC131 \uD3F4\uB354 \uACBD\uB85C" },
  btn_create: { en: "Create", ko: "\uC0DD\uC131\uD558\uAE30" },
  btn_cancel: { en: "Cancel", ko: "\uCDE8\uC18C" },
  btn_confirm: { en: "Confirm", ko: "\uD655\uC778" },
  notice_empty_path: { en: "\u{1F6A8} Please enter the folder path to create.", ko: "\u{1F6A8} \uC0DD\uC131\uD560 \uD3F4\uB354 \uACBD\uB85C\uB97C \uC785\uB825\uD574 \uC8FC\uC138\uC694." },
  // ----------------------------------------------------
  // Commands
  // ----------------------------------------------------
  cmd_sync_main: { en: "Sync Project Identifiers", ko: "\uD504\uB85C\uC81D\uD2B8 \uC2DD\uBCC4\uC790 \uB3D9\uAE30\uD654" },
  cmd_quick_capture: { en: "Manage Todo Items", ko: "Todo \uD56D\uBAA9 \uAD00\uB9AC" },
  cmd_daily_reset: { en: "Daily Reset", ko: "\uBA54\uC778 \uC2A4\uCF00\uC904 \uC77C\uAC04 \uB9C8\uAC10" },
  cmd_monthly_archive: { en: "Create Monthly Archive", ko: "\uC6D4\uAC04 \uC544\uCE74\uC774\uBE0C \uC0DD\uC131" },
  cmd_para_setup: { en: "Setup PARA System", ko: "PARA \uC9C0\uC2DD \uAD00\uB9AC \uC2DC\uC2A4\uD15C \uAD6C\uCD95" },
  cmd_zettelkasten_setup: { en: "Setup Zettelkasten System", ko: "\uC81C\uD154\uCE74\uC2A4\uD150 \uC9C0\uC2DD \uAD00\uB9AC \uC2DC\uC2A4\uD15C \uAD6C\uCD95" },
  cmd_monthly_stats: { en: "Extract Monthly Routine Stats to Archive", ko: "\uC6D4\uAC04 \uB8E8\uD2F4 \uB2EC\uC131\uB960 \uC544\uCE74\uC774\uBE0C \uCD94\uCD9C" },
  // ----------------------------------------------------
  // Quick Capture Modal
  // ----------------------------------------------------
  modal_add_task_title: { en: "\u270F\uFE0F Add Task", ko: "\u270F\uFE0F \uD560 \uC77C \uB4F1\uB85D" },
  modal_add_task_desc: { en: "Will be added instantly to the main schedule.", ko: "\uBA54\uC778 \uC2A4\uCF00\uC904\uC5D0 \uC989\uC2DC \uCD94\uAC00\uB429\uB2C8\uB2E4." },
  modal_add_task_desc_project: { en: "Will be added instantly to the project Execution section.", ko: "\uD504\uB85C\uC81D\uD2B8 \uC2E4\uD589 \uD0ED\uC5D0 \uC989\uC2DC \uCD94\uAC00\uB429\uB2C8\uB2E4." },
  modal_add_task_placeholder: { en: "e.g. Drink 2L water", ko: "\uC608: \uBB3C 2L \uB9C8\uC2DC\uAE30" },
  modal_add_task_btn: { en: "Save (Enter)", ko: "\uC800\uC7A5\uD558\uAE30 (Enter)" },
  modal_empty_warning: { en: "Please enter a task or text.", ko: "\uD560 \uC77C \uB610\uB294 \uD14D\uC2A4\uD2B8\uB97C \uC785\uB825\uD558\uC138\uC694." },
  // Todo Manager Modal
  todo_modal_title: { en: "\u2699\uFE0F Manage Todo Items", ko: "\u2699\uFE0F Todo \uD56D\uBAA9 \uAD00\uB9AC" },
  todo_modal_help_title: { en: "\u{1F4A1} Keyboard Shortcuts Guide", ko: "\u{1F4A1} \uD0A4\uBCF4\uB4DC \uB2E8\uCD95\uD0A4 \uC548\uB0B4" },
  todo_modal_help_move: { en: "\u2022 Alt + \u2191 / \u2193 : Move item order up / down", ko: "\u2022 Alt + \u2191 / \u2193 : \uD56D\uBAA9 \uC21C\uC11C \uC704/\uC544\uB798 \uC774\uB3D9" },
  todo_modal_help_indent: { en: "\u2022 Tab / Shift+Tab (or Alt + \u2192 / \u2190) : Indent (make child) / Outdent", ko: "\u2022 Tab / Shift+Tab (\uB610\uB294 Alt + \u2192 / \u2190) : \uB4E4\uC5EC\uC4F0\uAE30(\uC790\uC2DD\uD654) / \uB0B4\uC5B4\uC4F0\uAE30" },
  todo_modal_help_enter: { en: "Enter adds the item. Press Enter in the empty field to save and close.", ko: "Enter로 항목 추가 · 빈 입력칸에서 Enter로 저장 후 닫기" },
  todo_modal_help_date: { en: "\u2022 Click Date Box : Open calendar picker", ko: "\u2022 \uB0A0\uC9DC \uBC15\uC2A4 \uD074\uB9AD : \uB2EC\uB825 \uD31D\uC5C5 \uC624\uD508" },
  todo_modal_help_star: { en: "\u2022 Alt + S : Toggle Important (\u2B50)", ko: "\u2022 Alt + S : \uC911\uC694(\u2B50) \uD56D\uBAA9 \uD1A0\uAE00" },
  todo_modal_star_tooltip: { en: "Toggle Important (Alt+S)", ko: "\uC911\uC694 \uD45C\uC2DC \uD1A0\uAE00 (Alt+S)" },
  todo_modal_input_placeholder: { en: "Add new todo task... (Enter)", ko: "\uC0C8 \uD560 \uC77C \uCD94\uAC00... (Enter)" },
  // ----------------------------------------------------
  // Notices / Notifications
  // ----------------------------------------------------
  notice_task_added: { en: "\u2705 Task added to main schedule.", ko: "\u2705 \uD560 \uC77C\uC774 \uBA54\uC778 \uC2A4\uCF00\uC904\uC5D0 \uCD94\uAC00\uB418\uC5C8\uC2B5\uB2C8\uB2E4." },
  notice_project_exists: { en: "\u26A0\uFE0F Project with the same name already exists.", ko: "\u26A0\uFE0F \uB3D9\uC77C\uD55C \uC774\uB984\uC758 \uD504\uB85C\uC81D\uD2B8\uAC00 \uC774\uBBF8 \uC874\uC7AC\uD569\uB2C8\uB2E4." },
  notice_project_created: { en: "\u2705 New project note created: {projectName}", ko: "\u2705 \uC0C8 \uD504\uB85C\uC81D\uD2B8 \uB178\uD2B8\uAC00 \uC0DD\uC131\uB418\uC5C8\uC2B5\uB2C8\uB2E4: {projectName}" },
  notice_project_error: { en: "\u{1F6A8} An error occurred while creating the project.", ko: "\u{1F6A8} \uD504\uB85C\uC81D\uD2B8 \uC0DD\uC131 \uC911 \uC5D0\uB7EC\uAC00 \uBC1C\uC0DD\uD588\uC2B5\uB2C8\uB2E4." },
  notice_schedule_exists: { en: "\u2139\uFE0F Schedule Management note already exists.", ko: "\u2139\uFE0F \uC2A4\uCF00\uC904 \uAD00\uB9AC \uB178\uD2B8\uAC00 \uC774\uBBF8 \uC874\uC7AC\uD569\uB2C8\uB2E4." },
  notice_schedule_error: { en: "\u{1F6A8} An error occurred while creating the schedule management note.", ko: "\u{1F6A8} \uC2A4\uCF00\uC904 \uAD00\uB9AC \uB178\uD2B8 \uC0DD\uC131 \uC911 \uC5D0\uB7EC\uAC00 \uBC1C\uC0DD\uD588\uC2B5\uB2C8\uB2E4." },
  // ----------------------------------------------------
  // Parser Strings & Automated Generation
  // ----------------------------------------------------
  header_checklist: { en: "# Checklist", ko: "# \uCCB4\uD06C\uB9AC\uC2A4\uD2B8" },
  header_stats: { en: "# Stats", ko: "# \uD1B5\uACC4" },
  header_plan: { en: "# Plan", ko: "# \uACC4\uD68D" },
  header_record: { en: "# Record", ko: "# \uAE30\uB85D" },
  msg_no_data: { en: "> [!info] Segment {num}: No data", ko: "> [!info] {num}\uAD6C\uAC04: \uB370\uC774\uD130 \uC5C6\uC74C" },
  segment_1: { en: "Segment 1 (1st-10th)", ko: "1\uAD6C\uAC04 (1\uC77C~10\uC77C)" },
  segment_2: { en: "Segment 2 (11th-20th)", ko: "2\uAD6C\uAC04 (11\uC77C~20\uC77C)" },
  segment_3: { en: "Segment 3 (21st-End)", ko: "3\uAD6C\uAC04 (21\uC77C~\uB9D0\uC77C)" },
  monthly_total: { en: "Monthly Total Stats", ko: "\uC774\uB2EC\uC758 \uC804\uCCB4 \uC885\uD569 \uD1B5\uACC4" },
  // ----------------------------------------------------
  // Default Paths
  // ----------------------------------------------------
  default_main_schedule_path: { en: "1. Project/01.Schedule.md", ko: "1. Project/01.\uC2A4\uCF00\uC904.md" },
  default_archive_folder: { en: "4. Archive/98.Schedule", ko: "4. Archive/98.Schedule" },
  default_fleeting_memo_path: { en: "5. Zettelkasten/01.Fleeting/Fleeting Memo.md", ko: "5. Zettelkasten/01.Fleeting/\uC784\uC2DC \uBA54\uBAA8.md" },
  default_templates_folder: { en: "3. Resource/01.Templates", ko: "3. Resource/01.Templates" },
  default_project_directory: { en: "1. Project/00.Tasks", ko: "1. Project/00.Tasks" },
  default_stats_directory: { en: "4. Archive/99.Stats", ko: "4. Archive/99.Stats" },
  // Default Values
  // ----------------------------------------------------
  // System Notices (Synchronizer, ResetManager, Main)
  // ----------------------------------------------------
  sync_full_start: { en: "\u23F3 Starting full schedule sync...", ko: "\u23F3 \uC2A4\uCF00\uC904 \uC804\uCCB4 \uB3D9\uAE30\uD654 \uC2DC\uC791..." },
  sync_full_complete: { en: "\u2705 Full schedule sync complete!", ko: "\u2705 \uC2A4\uCF00\uC904 \uC804\uCCB4 \uB3D9\uAE30\uD654 \uC644\uB8CC!" },
  sync_fail_restore: { en: "\u{1F6A8} Sync failed: Original data restored.", ko: "\u{1F6A8} \uB3D9\uAE30\uD654 \uC2E4\uD328: \uC6D0\uBCF8 \uB370\uC774\uD130\uB97C \uBCF5\uAD6C\uD588\uC2B5\uB2C8\uB2E4." },
  sync_fail_critical: { en: "\u{1F6A8} Sync and restore failed. Please check files manually.", ko: "\u{1F6A8} \uB3D9\uAE30\uD654 \uC2E4\uD328 + \uBCF5\uAD6C\uB3C4 \uC2E4\uD328\uD588\uC2B5\uB2C8\uB2E4. \uD30C\uC77C\uC744 \uC218\uB3D9\uC73C\uB85C \uD655\uC778\uD574\uC8FC\uC138\uC694." },
  sync_dashboard_start: { en: "\u23F3 Updating schedule and dashboard...", ko: "\u23F3 \uC2A4\uCF00\uC904 \uBC18\uC601 \uBC0F \uB300\uC2DC\uBCF4\uB4DC \uAC31\uC2E0 \uC911..." },
  sync_no_main: { en: "\u{1F6A8} Cannot find the main schedule file.", ko: "\u{1F6A8} \uBA54\uC778 \uC2A4\uCF00\uC904 \uD30C\uC77C\uC744 \uCC3E\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4." },
  sync_update_fail_restore: { en: "\u{1F6A8} Update failed: Original data restored.", ko: "\u{1F6A8} \uBC18\uC601 \uC2E4\uD328: \uC6D0\uBCF8 \uB370\uC774\uD130\uB97C \uBCF5\uAD6C\uD588\uC2B5\uB2C8\uB2E4." },
  sync_update_fail_critical: { en: "\u{1F6A8} Update and restore failed. Please check files manually.", ko: "\u{1F6A8} \uBC18\uC601 \uC2E4\uD328 + \uBCF5\uAD6C\uB3C4 \uC2E4\uD328\uD588\uC2B5\uB2C8\uB2E4. \uD30C\uC77C\uC744 \uC218\uB3D9\uC73C\uB85C \uD655\uC778\uD574\uC8FC\uC138\uC694." },
  empty_project_dashboard: { en: "> (No active projects.)", ko: "> (\uC9C4\uD589 \uC911\uC778 \uD504\uB85C\uC81D\uD2B8\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4.)" },
  reset_prep_daily: { en: "\u23F3 Preparing daily reset...", ko: "\u23F3 \uC77C\uAC04 \uB9C8\uAC10 \uC900\uBE44 \uC911..." },
  reset_start_daily: { en: "\u23F3 Starting daily reset...", ko: "\u23F3 \uC77C\uAC04 \uB9C8\uAC10 \uBC0F \uB9AC\uC14B \uC2DC\uC791..." },
  reset_complete: { en: "\u2705 Ready for a new day!", ko: "\u2705 \uC0C8\uB85C\uC6B4 \uD558\uB8E8 \uC900\uBE44 \uC644\uB8CC!" },
  reset_fail_restore: { en: "\u{1F6A8} Reset failed: All related files restored.", ko: "\u{1F6A8} \uB9AC\uC14B \uC2E4\uD328: \uBAA8\uB4E0 \uC5F0\uAD00 \uD30C\uC77C\uC744 \uBCF5\uAD6C\uD588\uC2B5\uB2C8\uB2E4." },
  reset_fail_error: { en: "\u{1F6A8} Reset failed: An error occurred.", ko: "\u{1F6A8} \uB9AC\uC14B \uCD08\uAE30\uD654 \uC2E4\uD328: \uC5D0\uB7EC\uAC00 \uBC1C\uC0DD\uD588\uC2B5\uB2C8\uB2E4." },
  reset_archive_start: { en: "\u23F3 Starting manual monthly stats archiving...", ko: "\u23F3 \uC6D4\uAC04 \uD1B5\uACC4 \uC218\uB3D9 \uC544\uCE74\uC774\uBE59 \uC2DC\uC791..." },
  reset_archive_no_table: { en: "\u26A0\uFE0F Cannot find checklist table to archive.", ko: "\u26A0\uFE0F \uC544\uCE74\uC774\uBE59\uD560 \uCCB4\uD06C\uB9AC\uC2A4\uD2B8 \uD45C\uB97C \uCC3E\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4." },
  reset_archive_no_data: { en: "\u26A0\uFE0F Not enough data in the checklist table.", ko: "\u26A0\uFE0F \uCCB4\uD06C\uB9AC\uC2A4\uD2B8 \uD45C\uC5D0 \uB370\uC774\uD130\uAC00 \uBD80\uC871\uD569\uB2C8\uB2E4." },
  reset_archive_complete: { en: "\u2705 Manual monthly stats archiving and dashboard update complete!", ko: "\u2705 \uC6D4\uAC04 \uD1B5\uACC4 \uC218\uB3D9 \uC544\uCE74\uC774\uBE59 \uBC0F \uB300\uC2DC\uBCF4\uB4DC \uAC31\uC2E0 \uC644\uB8CC!" },
  reset_archive_no_dashboard: { en: "\u26A0\uFE0F No generated stats dashboard found.", ko: "\u26A0\uFE0F \uC0DD\uC131\uB41C \uD1B5\uACC4 \uB300\uC2DC\uBCF4\uB4DC\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4." },
  reset_archive_fail_restore: { en: "\u{1F6A8} Archiving failed: Original data restored.", ko: "\u{1F6A8} \uC544\uCE74\uC774\uBE59 \uC2E4\uD328: \uC6D0\uBCF8 \uB370\uC774\uD130\uB97C \uBCF5\uAD6C\uD588\uC2B5\uB2C8\uB2E4." },
  reset_archive_fail_error: { en: "\u{1F6A8} An error occurred during archiving.", ko: "\u{1F6A8} \uC544\uCE74\uC774\uBE59 \uC911 \uC5D0\uB7EC\uAC00 \uBC1C\uC0DD\uD588\uC2B5\uB2C8\uB2E4." },
  reset_archive_fail_critical: { en: "\u{1F6A8} Archiving and restore failed. Please check files manually.", ko: "\u{1F6A8} \uC544\uCE74\uC774\uBE59 \uC2E4\uD328 + \uBCF5\uAD6C\uB3C4 \uC2E4\uD328\uD588\uC2B5\uB2C8\uB2E4. \uD30C\uC77C\uC744 \uC218\uB3D9\uC73C\uB85C \uD655\uC778\uD574\uC8FC\uC138\uC694." },
  notice_project_name_req: { en: "Please enter a project name.", ko: "\uD504\uB85C\uC81D\uD2B8\uBA85\uC744 \uC785\uB825\uD574\uC8FC\uC138\uC694." },
  notice_not_project_folder: { en: "\u26A0\uFE0F The currently open note is not in the project folder.", ko: "\u26A0\uFE0F \uD604\uC7AC \uC5F4\uB824 \uC788\uB294 \uB178\uD2B8\uAC00 \uD504\uB85C\uC81D\uD2B8 \uD3F4\uB354\uC5D0 \uC18D\uD574 \uC788\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4." },
  notice_add_task_error: { en: "\u{1F6A8} An error occurred while adding the task.", ko: "\u{1F6A8} \uD560 \uC77C \uCD94\uAC00 \uB3C4\uC911 \uC5D0\uB7EC\uAC00 \uBC1C\uC0DD\uD588\uC2B5\uB2C8\uB2E4." },
  notice_sync_project_complete: { en: "\u{1F504} Schedule sync complete.", ko: "\u{1F504} \uC2A4\uCF00\uC904 \uB3D9\uAE30\uD654\uAC00 \uC644\uB8CC\uB418\uC5C8\uC2B5\uB2C8\uB2E4." },
  notice_no_active_sync: { en: "\u26A0\uFE0F No active document to sync.", ko: "\u26A0\uFE0F \uB3D9\uAE30\uD654\uD560 \uD65C\uC131 \uBB38\uC11C\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4." },
  notice_para_created2: { en: "\u2705 PARA system folder structure and manual created.", ko: "\u2705 PARA \uC2DC\uC2A4\uD15C \uD3F4\uB354 \uAD6C\uC870 \uBC0F \uAC00\uC774\uB4DC \uBB38\uC11C\uAC00 \uC0DD\uC131\uB418\uC5C8\uC2B5\uB2C8\uB2E4." },
  notice_para_error2: { en: "\u{1F6A8} An error occurred while creating PARA system structure.", ko: "\u{1F6A8} PARA \uC2DC\uC2A4\uD15C \uAD6C\uC870 \uC0DD\uC131 \uC911 \uC5D0\uB7EC\uAC00 \uBC1C\uC0DD\uD588\uC2B5\uB2C8\uB2E4." },
  notice_zettel_created2: { en: "\u2705 Zettelkasten folder structure and manual created.", ko: "\u2705 \uC81C\uD154\uCE74\uC2A4\uD150 \uD3F4\uB354 \uAD6C\uC870 \uBC0F \uAC00\uC774\uB4DC \uBB38\uC11C\uAC00 \uC0DD\uC131\uB418\uC5C8\uC2B5\uB2C8\uB2E4." },
  notice_zettel_error2: { en: "\u{1F6A8} An error occurred while creating Zettelkasten structure.", ko: "\u{1F6A8} \uC81C\uD154\uCE74\uC2A4\uD150 \uAD6C\uC870 \uC0DD\uC131 \uC911 \uC5D0\uB7EC\uAC00 \uBC1C\uC0DD\uD588\uC2B5\uB2C8\uB2E4." },
  notice_quick_memo_created: { en: "\u{1F4DD} New fleeting memo file created.", ko: "\u{1F4DD} \uC0C8 \uC784\uC2DC \uBA54\uBAA8 \uD30C\uC77C\uC774 \uC0DD\uC131\uB418\uC5C8\uC2B5\uB2C8\uB2E4." },
  notice_quick_memo_error: { en: "\u{1F6A8} An error occurred while creating or opening fleeting memo.", ko: "\u{1F6A8} \uC784\uC2DC \uBA54\uBAA8\uB97C \uC0DD\uC131\uD558\uAC70\uB098 \uC5EC\uB294 \uB3C4\uC911 \uC5D0\uB7EC\uAC00 \uBC1C\uC0DD\uD588\uC2B5\uB2C8\uB2E4." },
  // ----------------------------------------------------
  // Additional Missed Translations
  // ----------------------------------------------------
  sync_project_complete: { en: "\u2705 [{noteName}] Schedule sync complete!", ko: "\u2705 [{noteName}] \uC2A4\uCF00\uC904 \uBC18\uC601 \uC644\uB8CC!" },
  progress_label: { en: "Progress", ko: "\uC9C4\uD589\uB3C4" },
  overall_project_summary: { en: "\u{1F680} Overall Project Summary", ko: "\u{1F680} \uC804\uCCB4 \uD504\uB85C\uC81D\uD2B8 \uC694\uC57D" },
  overall_project_summary_desc: { en: "\u{1F680} Overall project summary dashboard and callouts will be updated here in real time.", ko: "\u{1F680} \uC804\uCCB4 \uD504\uB85C\uC81D\uD2B8 \uC694\uC57D \uB300\uC2DC\uBCF4\uB4DC \uBC0F \uCF5C\uC544\uC6C3 \uBAA9\uB85D\uC774 \uC5EC\uAE30\uC5D0 \uC2E4\uC2DC\uAC04\uC73C\uB85C \uAC31\uC2E0\uB429\uB2C8\uB2E4." },
  progress_need_write: { en: "\u{1F6A8} Needs Writing!", ko: "\u{1F6A8} \uC791\uC131 \uD544\uC694!" },
  // ----------------------------------------------------
  // Calendar Widget UI
  // ----------------------------------------------------
  cal_sun: { en: "Sun", ko: "\uC77C" },
  cal_mon: { en: "Mon", ko: "\uC6D4" },
  cal_tue: { en: "Tue", ko: "\uD654" },
  cal_wed: { en: "Wed", ko: "\uC218" },
  cal_thu: { en: "Thu", ko: "\uBAA9" },
  cal_fri: { en: "Fri", ko: "\uAE08" },
  cal_sat: { en: "Sat", ko: "\uD1A0" },
  cal_delete: { en: "Clear", ko: "\uC0AD\uC81C" },
  cal_today: { en: "Today", ko: "\uC624\uB298" },
  cal_tooltip: { en: "Set Date", ko: "\uB0A0\uC9DC \uC9C0\uC815" },
  // Command Palette
  cmd_push_project: { en: "Push Project Info to Schedule", ko: "\uD604\uC7AC \uD504\uB85C\uC81D\uD2B8 \uC815\uBCF4\uB97C \uC2A4\uCF00\uC904\uC5D0 \uBC18\uC601" },
  cmd_refresh_view: { en: "Refresh Active View Sync", ko: "\uD604\uC7AC \uCC3D \uC218\uB3D9 \uB3D9\uAE30\uD654 \uC2E4\uD589" },
  cmd_create_project: { en: "Create New Project", ko: "\uC0C8 \uD504\uB85C\uC81D\uD2B8 \uB178\uD2B8 \uC0DD\uC131" },
  cmd_create_schedule: { en: "Create Today's Schedule", ko: "\uC624\uB298\uC758 \uC77C\uC815 \uAD00\uB9AC \uB178\uD2B8 \uC0DD\uC131" },
  cmd_setup_para: { en: "Setup PARA Folder Structure", ko: "\uC6D0\uD074\uB9AD PARA \uC2DC\uC2A4\uD15C \uD3F4\uB354 \uAD6C\uC870 \uC0DD\uC131" },
  cmd_setup_zettel: { en: "Setup Zettelkasten Structure", ko: "\uC6D0\uD074\uB9AD \uC81C\uD154\uCE74\uC2A4\uD150 \uD3F4\uB354 \uAD6C\uC870 \uC0DD\uC131" },
  // New Notices
  notice_no_schedule_path: { en: "\u{1F6A8} Schedule Management note not found. Check path: {path}", ko: "\u{1F6A8} \uC2A4\uCF00\uC904 \uAD00\uB9AC \uB178\uD2B8\uB97C \uCC3E\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4. \uACBD\uB85C\uB97C \uD655\uC778\uD558\uC138\uC694: {path}" },
  notice_no_schedule: { en: "\u{1F6A8} Schedule Management note not found: {path}", ko: "\u{1F6A8} \uC2A4\uCF00\uC904 \uAD00\uB9AC \uB178\uD2B8\uB97C \uCC3E\uC744 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4: {path}" },
  notice_archive_updating: { en: "\u{1F4C2} Updating weekly archive...", ko: "\u{1F4C2} \uC8FC\uAC04 \uC544\uCE74\uC774\uBE0C \uAC31\uC2E0 \uC911..." },
  notice_project_emptied: { en: "\u2705 [{noteName}] Project was emptied and pushed to schedule.", ko: "\u2705 [{noteName}] \uD504\uB85C\uC81D\uD2B8\uAC00 \uBE44\uC6CC\uC838 \uC2A4\uCF00\uC904\uC5D0 \uBC18\uC601\uB418\uC5C8\uC2B5\uB2C8\uB2E4." },
  no_info: { en: "(No info)", ko: "(\uC815\uBCF4\uC5C6\uC74C)" },
  no_data: { en: "No data to display.", ko: "\uD45C\uC2DC\uD560 \uB370\uC774\uD130\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4." },
  stats_title: { en: "Checklist Statistics", ko: "\uCCB4\uD06C\uB9AC\uC2A4\uD2B8 \uD1B5\uACC4" },
  // ----------------------------------------------------
  // Daily Reset Modal & Stats Table
  // ----------------------------------------------------
  modal_reset_title: { en: "\u{1F324}\uFE0F Daily Reset & Review", ko: "\u{1F324}\uFE0F \uC77C\uAC04 \uB9C8\uAC10 \uBC0F \uB370\uC77C\uB9AC \uB9AC\uC14B" },
  modal_review_label: { en: "Today's Review", ko: "\uC624\uB298\uC758 \uD68C\uACE0" },
  modal_review_desc: { en: "Enter your thoughts or reflections for today.", ko: "\uC624\uB298 \uD558\uB8E8\uC758 \uC0DD\uAC01\uC774\uB098 \uC18C\uD68C\uB97C \uAE30\uC785\uD558\uC138\uC694." },
  modal_review_placeholder: { en: "Write your review for today here...", ko: "\uC5EC\uAE30\uC5D0 \uC624\uB298\uC758 \uD68C\uACE0\uB97C \uC791\uC131\uD558\uC138\uC694..." },
  modal_step_label: { en: "Tomorrow's Step", ko: "\uB0B4\uC77C\uC758 Step" },
  modal_step_desc: { en: "Enter your core D-day goal to execute tomorrow.", ko: "\uB0B4\uC77C \uC2E4\uD589\uD560 \uD575\uC2EC \uB514\uB370\uC774 \uBAA9\uD45C\uB97C \uAE30\uC785\uD558\uC138\uC694." },
  modal_step_placeholder: { en: "e.g. Follow the plan...", ko: "\uC608: \uACC4\uD68D \uB530\uB77C \uC6C0\uC9C1\uC774\uAE30 \uB4F1..." },
  modal_submit_btn: { en: "Submit & Finish", ko: "\uC81C\uCD9C \uBC0F \uB9C8\uAC10" },
  table_header_item: { en: "Item", ko: "\uD56D\uBAA9" },
  table_header_chart: { en: "Cumulative Chart", ko: "\uC138\uBD80 \uB204\uC801 \uADF8\uB798\uD504" },
  // Essential Plugins
  settings_header_plugins: { en: "Essential Plugins", ko: "\uD544\uC218 \uD50C\uB7EC\uADF8\uC778 \uC548\uB0B4" },
  settings_plugins_name: { en: "Required Plugins List", ko: "\uD544\uC218 \uD50C\uB7EC\uADF8\uC778 \uBAA9\uB85D \uD655\uC778" },
  settings_plugins_desc: { en: "View the list of plugins required for MyWorld Task Manager to work perfectly.", ko: "MyWorld Task Manager\uB97C 100% \uD65C\uC6A9\uD558\uAE30 \uC704\uD574 \uD568\uAED8 \uC124\uCE58\uD574\uC57C \uD558\uB294 \uD544\uC218 \uD50C\uB7EC\uADF8\uC778 \uBAA9\uB85D\uC744 \uD655\uC778\uD569\uB2C8\uB2E4." },
  settings_plugins_btn: { en: "View Plugins", ko: "\uBAA9\uB85D \uBCF4\uAE30" },
  modal_plugins_title: { en: "Essential & Recommended Plugins", ko: "\uD544\uC218 \uBC0F \uAD8C\uC7A5 \uD50C\uB7EC\uADF8\uC778 \uC548\uB0B4" },
  modal_plugins_desc: { en: "To fully utilize this plugin, please install and enable the following plugins in Obsidian:\n\n\u{1F6A8} [Required] Advanced URI (by Vinzent03)\nWhy? The 'Magic Buttons' (Quick Capture, Daily Reset, Monthly Archive, etc.) in the daily schedule use `obsidian://advanced-uri` links. Without this plugin, clicking them will do nothing.\n\n\u{1F31F} [Highly Recommended] Periodic Notes\nWhy? Helpful for seamlessly navigating and managing your daily schedule notes every day, in addition to the plugin's built-in creation button.\n\n\u{1F31F} [Highly Recommended] Calendar (by Liam Cain)\nWhy? Highly recommended for quickly navigating between daily schedules using the right sidebar calendar.", ko: "\uC774 \uD50C\uB7EC\uADF8\uC778\uC744 100% \uD65C\uC6A9\uD558\uAE30 \uC704\uD574 \uB2E4\uC74C \uD50C\uB7EC\uADF8\uC778\uB4E4\uC744 \uAF2D \uD568\uAED8 \uC124\uCE58\uD574 \uC8FC\uC138\uC694:\n\n\u{1F6A8} [\uD544\uC218] Advanced URI (by Vinzent03)\n\uC65C \uD544\uC694\uD55C\uAC00\uC694? \uB370\uC77C\uB9AC \uC2A4\uCF00\uC904 \uC0C1\uB2E8\uC758 '\uB9E4\uC9C1 \uBC84\uD2BC(\uBE60\uB978 \uCEA1\uCC98, \uC77C\uAC04 \uB9C8\uAC10 \uB4F1)'\uC740 \uBA85\uB839 \uC2E4\uD589\uC744 \uC704\uD574 \uC774 \uD50C\uB7EC\uADF8\uC778\uC5D0 \uC758\uC874\uD569\uB2C8\uB2E4. \uC124\uCE58\uD558\uC9C0 \uC54A\uC73C\uBA74 \uBC84\uD2BC\uC744 \uB20C\uB7EC\uB3C4 \uBC18\uC751\uD558\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4.\n\n\u{1F31F} [\uAC15\uB825 \uAD8C\uC7A5] Periodic Notes\n\uC65C \uD544\uC694\uD55C\uAC00\uC694? \uD50C\uB7EC\uADF8\uC778\uC5D0 \uB0B4\uC7A5\uB41C '\uC2A4\uCF00\uC904 \uC790\uB3D9 \uC0DD\uC131' \uBC84\uD2BC \uC678\uC5D0\uB3C4, \uB9E4\uC77C \uC0C8\uB85C\uC6B4 \uC2A4\uCF00\uC904 \uB178\uD2B8\uB97C \uC27D\uAC8C \uAD00\uB9AC\uD558\uACE0 \uB2E4\uB978 \uB0A0\uC9DC\uB85C \uC774\uB3D9\uD558\uB824\uBA74 \uAD8C\uC7A5\uB429\uB2C8\uB2E4.\n\n\u{1F31F} [\uAC15\uB825 \uAD8C\uC7A5] Calendar (by Liam Cain)\n\uC65C \uD544\uC694\uD55C\uAC00\uC694? \uC6B0\uCE21 \uC0AC\uC774\uB4DC\uBC14\uC5D0 \uB2EC\uB825\uC744 \uB744\uC6CC\uB450\uACE0 \uD2B9\uC815 \uB0A0\uC9DC\uC758 \uC2A4\uCF00\uC904\uB85C \uBE60\uB974\uAC8C \uC774\uB3D9\uD558\uAE30 \uC704\uD574 \uAC00\uC7A5 \uCC30\uB5A1\uAD81\uD569\uC785\uB2C8\uB2E4." },
  // ----------------------------------------------------
  // Project Overview & Plan Modals
  // ----------------------------------------------------
  header_overview: { en: "# Overview", ko: "# \uAC1C\uC694" },
  cmd_edit_project_overview: { en: "Edit Project Overview", ko: "\uD504\uB85C\uC81D\uD2B8 \uAC1C\uC694 \uAD00\uB9AC" },
  cmd_edit_project_plan: { en: "Edit Project Plan", ko: "\uD504\uB85C\uC81D\uD2B8 \uACC4\uD68D \uAD00\uB9AC" },
  overview_modal_title: { en: "\u2699\uFE0F Manage Project Overview", ko: "\u2699\uFE0F \uD504\uB85C\uC81D\uD2B8 \uAC1C\uC694 \uAD00\uB9AC" },
  plan_modal_title: { en: "\u2699\uFE0F Manage Project Plan", ko: "\u2699\uFE0F \uD504\uB85C\uC81D\uD2B8 \uACC4\uD68D \uAD00\uB9AC" },
  overview_period_title: { en: "\u{1F4C5} Period Setting", ko: "\u{1F4C5} \uAE30\uD55C \uC124\uC815" },
  overview_start_date: { en: "Start Date", ko: "\uC2DC\uC791\uC77C" },
  overview_end_date: { en: "End Date", ko: "\uC885\uB8CC\uC77C" },
  overview_goals_title: { en: "\u{1F3AF} Core Goals", ko: "\u{1F3AF} \uD575\uC2EC \uBAA9\uD45C" },
  overview_goal_placeholder: { en: "New goal · Enter adds", ko: "새 목표 · Enter 추가" },
  overview_save_btn: { en: "\u{1F4BE} Save Overview", ko: "\u{1F4BE} \uAC1C\uC694 \uC800\uC7A5" },
  plan_progress_label: { en: "\u{1F4CA} Plan Progress", ko: "\u{1F4CA} \uACC4\uD68D \uC2E4\uC2DC\uAC04 \uC9C4\uD589\uB3C4" },
  plan_add_placeholder: { en: "New plan task · Enter adds", ko: "새 계획 항목 · Enter 추가" },
  plan_save_btn: { en: "\u{1F4BE} Save & Sync", ko: "\u{1F4BE} \uC800\uC7A5 \uBC0F \uC591\uBC29\uD5A5 \uB3D9\uAE30\uD654" },
  notice_overview_saved: { en: "\u2705 Project overview updated successfully.", ko: "\u2705 \uD504\uB85C\uC81D\uD2B8 \uAC1C\uC694\uAC00 \uC131\uACF5\uC801\uC73C\uB85C \uC5C5\uB370\uC774\uD2B8\uB418\uC5C8\uC2B5\uB2C8\uB2E4." },
  notice_plan_saved: { en: "\u2705 Project plan and progress updated successfully.", ko: "\u2705 \uD504\uB85C\uC81D\uD2B8 \uACC4\uD68D \uBC0F \uC9C4\uD589\uB3C4\uAC00 \uC131\uACF5\uC801\uC73C\uB85C \uC5C5\uB370\uC774\uD2B8\uB418\uC5C8\uC2B5\uB2C8\uB2E4." },
  notice_copy_to_exec: { en: "\u2705 Copied to Execution tab!", ko: "\u2705 \uC2E4\uD589 \uD0ED\uC73C\uB85C \uBCF5\uC0AC \uC644\uB8CC!" },
  help_overview_title: { en: "Keyboard Shortcuts Guide", ko: "\uB2E8\uCD95\uD0A4 \uC0AC\uC6A9 \uC124\uBA85\uC11C" },
  help_overview_enter: { en: "\u2022 Enter : Add new goal in input / Save when empty", ko: "\u2022 Enter : \uC785\uB825\uCC3D\uC5D0\uC11C \uC0C8 \uBAA9\uD45C \uCD94\uAC00 / \uBE48 \uCE78\uC5D0\uC11C \uC5D4\uD130 \uC2DC \uC800\uC7A5" },
  help_overview_indent: { en: "\u2022 Tab / Shift+Tab : Indent sub-goal (1., 2. -> Bullet)", ko: "\u2022 Tab / Shift+Tab : \uD558\uC704 \uBAA9\uD45C \uB4E4\uC5EC\uC4F0\uAE30 (1., 2. -> \uBD88\uB9BF)" },
  help_overview_move: { en: "\u2022 Alt + \u2191/\u2193 : Move goal order", ko: "\u2022 Alt + \u2191/\u2193 : \uBAA9\uD45C \uC21C\uC11C \uC774\uB3D9" },
  // ----------------------------------------------------
  // Monthly Transition & Archive
  // ----------------------------------------------------
  modal_monthly_transition_title: { en: "\u{1F5D3}\uFE0F A new month has started!", ko: "\u{1F5D3}\uFE0F \uC0C8\uB85C\uC6B4 \uB2EC\uC774 \uC2DC\uC791\uB418\uC5C8\uC2B5\uB2C8\uB2E4!" },
  modal_monthly_transition_desc: { en: "Would you like to safely archive last month's checklist and start fresh for this month?", ko: "\uC9C0\uB09C \uB2EC\uC758 \uCCB4\uD06C\uB9AC\uC2A4\uD2B8 \uAE30\uB85D\uC744 \uC6D4\uAC04 \uC544\uCE74\uC774\uBE0C\uC5D0 \uC548\uC804\uD558\uAC8C \uBC31\uC5C5\uD558\uACE0, \uC774\uBC88 \uB2EC \uCCB4\uD06C\uB9AC\uC2A4\uD2B8\uB97C \uAE68\uB057\uD558\uAC8C \uBE44\uC6B8\uAE4C\uC694?" },
  modal_monthly_transition_btn_confirm: { en: "\u{1F680} Archive & Reset", ko: "\u{1F680} \uC544\uCE74\uC774\uBE0C \uD6C4 \uBE44\uC6B0\uAE30" },
  modal_monthly_transition_btn_later: { en: "\u23F3 Later", ko: "\u23F3 \uB098\uC911\uC5D0 \uD558\uAE30" },
  notice_monthly_reset_success: { en: "\u{1F5D3}\uFE0F Previous month archived and checklist reset for the new month!", ko: "\u{1F5D3}\uFE0F \uC9C0\uB09C \uB2EC \uAE30\uB85D\uC774 \uC544\uCE74\uC774\uBE0C\uB418\uACE0, \uC0C8 \uB2EC \uCCB4\uD06C\uB9AC\uC2A4\uD2B8\uAC00 \uCD08\uAE30\uD654\uB418\uC5C8\uC2B5\uB2C8\uB2E4!" },
  cmd_monthly_reset_archive: { en: "Archive and reset monthly checklist", ko: "\uC774\uB2EC\uC758 \uCCB4\uD06C\uB9AC\uC2A4\uD2B8 \uC544\uCE74\uC774\uBE0C \uBC0F \uBE44\uC6B0\uAE30" }
};
function t(key, language, params = {}) {
  const lang = language === "ko" ? "ko" : "en";
  if (!translations[key]) {
    console.warn(`[i18n] Missing translation key: ${key}`);
    return String(key);
  }
  let text = translations[key][lang] || translations[key]["en"] || String(key);
  for (const [paramKey, paramValue] of Object.entries(params)) {
    text = text.replace(new RegExp(`{${paramKey}}`, "g"), String(paramValue));
  }
  return text;
}

