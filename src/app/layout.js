import "./globals.css";
import { AuthContextProvider } from "../context/AuthContext";
import { CategoryProvider } from "../context/CategoryContext";
import { CartProvider } from "../context/CartContext";
import { WishlistProvider } from "../context/WishlistContext";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import WhatsAppButton from "../components/WhatsAppButton";

export const metadata = {
  title: "dichoos — Farm Fresh Organic Grocery & Daily Essentials",
  description: "Order 100% organic farm fresh vegetables, fruits, dairy products, and daily groceries delivered to your doorstep within 2 hours.",
  icons: {
    icon: "/favicon.ico",
    apple: "/images/big_save_smile_logo.png",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#16a34a",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="flex flex-col min-h-screen antialiased bg-slate-50 text-slate-900 font-sans print:block print:min-h-0 print:bg-white" suppressHydrationWarning>
        <AuthContextProvider>
          <CategoryProvider>
            <CartProvider>
              <WishlistProvider>
                <div className="print:hidden">
                  <Navbar />
                </div>
                <main className="flex-grow print:block print:min-h-0 print:m-0 print:p-0">
                  {children}
                </main>
                <div className="print:hidden">
                  <WhatsAppButton />
                  <Footer />
                </div>
              </WishlistProvider>
            </CartProvider>
          </CategoryProvider>
        </AuthContextProvider>
      </body>
    </html>
  );
}
