import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Link, useSearchParams } from 'react-router-dom';
import BrowseSearch from '../components/BrowseSearch';
import { motion } from 'framer-motion';
import type { Variants } from 'framer-motion';

type Category = { id: string; name: string };
type Service = { 
  id: string; 
  title: string; 
  price: number; 
  image_url: string; 
  users: { name: string; avatar_url: string };
};

export default function Browse() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeCategoryId = searchParams.get('category');

  const [categories, setCategories] = useState<Category[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);

  const containerVariants: Variants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.1, delayChildren: 0.1 }
    }
  };

  const cardVariants: Variants = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: 'easeOut' } }
  };

  useEffect(() => {
    const fetchBrowseData = async () => {
      setLoading(true);
      try {
        // Fetch categories
        const { data: catData } = await supabase.from('categories').select('id, name');
        if (catData) setCategories(catData);

        // Fetch services
        let query = supabase.from('services').select(`
          id, title, price, image_url,
          users:seller_id(name, avatar_url)
        `).eq('active', true);

        if (activeCategoryId) {
          query = query.eq('category_id', activeCategoryId);
        }

        const searchQuery = searchParams.get('q');
        if (searchQuery) {
          query = query.or(`title.ilike.%${searchQuery}%,description.ilike.%${searchQuery}%`);
        }

        const { data: srvData } = await query;
        if (srvData) setServices(srvData as unknown as Service[]);
      } catch (err) {
        console.error("Error fetching data", err);
      } finally {
        setLoading(false);
      }
    };

    fetchBrowseData();
  }, [activeCategoryId, searchParams]);

  return (
    <div className="flex-1 bg-background">
      <div className="max-w-7xl mx-auto px-6 py-12">
        {/* Search Bar */}
        <BrowseSearch />
        
        <div className="flex flex-col md:flex-row gap-12 mt-8">
          {/* Sidebar Filters */}
          <aside className="w-full md:w-64 shrink-0 glass-panel p-6 rounded-2xl animate-fade-in-up md:sticky md:top-24 md:self-start z-10 max-h-[calc(100vh-8rem)] overflow-y-auto" style={{ animationDelay: '0.1s' }}>
            <h2 className="text-2xl font-serif mb-6">Filters</h2>
            <div className="space-y-4">
            <div>
              <h3 className="font-medium mb-3 text-xs uppercase tracking-widest text-muted-foreground">Categories</h3>
              <ul className="space-y-2">
                <li>
                  <button 
                    onClick={() => setSearchParams({})}
                    className={`text-left w-full hover:text-primary transition-colors ${!activeCategoryId ? 'font-bold text-primary' : 'text-foreground'}`}
                  >
                    All Categories
                  </button>
                </li>
                {categories.map(c => (
                  <li key={c.id}>
                    <button 
                      onClick={() => setSearchParams({ category: c.id })}
                      className={`text-left w-full hover:text-primary transition-colors ${activeCategoryId === c.id ? 'font-bold text-primary' : 'text-foreground'}`}
                    >
                      {c.name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1">
          <h1 className="text-4xl font-serif mb-8">Browse Services</h1>
          
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
              {[1, 2, 3, 4, 5, 6].map(i => (
                <div key={i} className="animate-pulse">
                  <div className="bg-muted rounded-xl aspect-[4/3] mb-4"></div>
                  <div className="h-4 bg-muted rounded w-1/3 mb-3"></div>
                  <div className="h-6 bg-muted rounded w-3/4 mb-2"></div>
                  <div className="h-6 bg-muted rounded w-1/4"></div>
                </div>
              ))}
            </div>
          ) : services.length === 0 ? (
            <div className="py-24 text-center border-2 border-dashed border-border rounded-xl">
              <h3 className="text-2xl font-serif text-muted-foreground mb-2">No services found</h3>
              <p className="text-muted-foreground">Try adjusting your filters to find what you're looking for.</p>
            </div>
          ) : (
            <motion.div 
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8"
              variants={containerVariants}
              initial="hidden"
              whileInView="show"
              viewport={{ once: true, margin: "-50px" }}
            >
              {services.map(service => (
                <motion.div key={service.id} variants={cardVariants}>
                  <Link to={`/service/${service.id}`} className="group block cursor-pointer glass-card p-3 rounded-2xl h-full">
                    <div className="relative rounded-xl overflow-hidden aspect-[4/3] mb-4">
                      <img src={service.image_url} alt={service.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                    </div>
                    <div className="px-1 py-2">
                      <div className="flex items-center gap-2">
                        <img src={service.users?.avatar_url || 'https://www.gravatar.com/avatar/?d=mp'} alt={service.users?.name || 'Unknown'} className="w-6 h-6 rounded-full object-cover" />
                        <span className="text-sm font-medium">{service.users?.name || 'Unknown Seller'}</span>
                      </div>
                      <h3 className="font-serif text-xl mb-2 group-hover:text-primary transition-colors line-clamp-2">{service.title}</h3>
                      <p className="font-medium text-lg">From ${service.price}</p>
                    </div>
                  </Link>
                </motion.div>
              ))}
            </motion.div>
          )}
        </main>
        </div>
      </div>
    </div>
  );
}
