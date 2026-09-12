/** Narrow declaration of the public 0.3 API used by Ledgerly. pdfmake is CJS
 * JavaScript; this adapter avoids mixing incompatible 0.2 and 0.3 @types APIs. */
declare module 'pdfmake' {
  const pdfmake: {
    addFonts(
      fonts: Record<
        string,
        {
          normal: string;
          bold: string;
          italics: string;
          bolditalics: string;
        }
      >,
    ): void;
    setUrlAccessPolicy(check: (url: string) => boolean): void;
    setLocalAccessPolicy(check: (path: string) => boolean): void;
    createPdf(document: object): {
      getBuffer(): Promise<Buffer>;
    };
  };
  export = pdfmake;
}
