# Frontend QA Runner

Use the Playwright frontend QA runner to verify a running page at representative
desktop and mobile viewports. Install the optional browser tooling with
`ai-dev setup --frontend-qa` before using the `run_frontend_qa` MCP tool.

Provide the project and routes to check. Pass a URL and set
`start_dev_server: false` when the app is already running. For responsive
pages, choose named viewports and include the important interaction scenarios,
such as form validation or opening a menu on a narrow screen.

Review the screenshots together with console and network errors, horizontal
overflow, and basic and axe accessibility findings. Inspect loading, empty,
error, and success states where they matter. Browser checks complement a manual
review of keyboard navigation and visual quality.

## Доступность интерфейса

Пройдите форму с клавиатуры. Убедитесь, что фокус виден на каждом шаге и
возвращается к кнопке после закрытия диалога. Проверьте контраст текста,
затем включите скринридер и убедитесь, что он озвучивает названия полей,
состояние кнопок и ошибки. Если используются атрибуты ARIA, сравните их
значения с текущим состоянием интерфейса.
