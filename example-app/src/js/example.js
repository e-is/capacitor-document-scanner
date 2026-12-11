import { DocumentScanner } from '@sumaris-net/capacitor-document-scanner';

window.testEcho = () => {
    const inputValue = document.getElementById("echoInput").value;
    DocumentScanner.echo({ value: inputValue })
}
