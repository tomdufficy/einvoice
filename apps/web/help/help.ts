import { setupLangSwitch, t } from "../src/i18n";

const setTitle = () => { document.title = t("Help · E-Invoice", "Hilfe · E-Invoice"); };
setupLangSwitch(document.getElementById("lang") as HTMLButtonElement, setTitle);
setTitle();
