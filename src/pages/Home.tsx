import { Link } from 'react-router-dom';
import { ArrowRight, Zap } from 'lucide-react';
import { motion, useScroll, useTransform } from 'framer-motion';
import type { Variants } from 'framer-motion';

const CATEGORIES = [
  { id: '1', name: 'Programming & Tech', image: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&q=80&w=400' },
  { id: '2', name: 'Design & Creative', image: 'https://images.unsplash.com/photo-1561070791-2526d30994b5?auto=format&fit=crop&q=80&w=400' },
  { id: '3', name: 'Writing & Translation', image: 'https://images.unsplash.com/photo-1471107340929-a87cd0f5b5f3?auto=format&fit=crop&q=80&w=400' },
  { id: '4', name: 'Digital Marketing', image: 'https://images.unsplash.com/photo-1432888498266-38ffec3eaf0a?auto=format&fit=crop&q=80&w=400' },
  { id: '5', name: 'Music & Audio', image: 'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?auto=format&fit=crop&q=80&w=400' },
];

const SEED_SERVICES = [
  { id: '1', title: 'I will build a React Web App', author: 'Alex Rivera', price: 150, image: 'https://images.unsplash.com/photo-1633356122544-f134324a6cee?auto=format&fit=crop&q=80&w=400', avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=100' },
  { id: '2', title: 'Professional Logo Design', author: 'Sarah Chen', price: 85, image: 'https://images.unsplash.com/photo-1626785774573-4b799315345d?auto=format&fit=crop&q=80&w=400', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=100' },
  { id: '3', title: 'SEO Optimized Blog Posts', author: 'Marcus Johnson', price: 45, image: 'https://images.unsplash.com/photo-1499750310107-5fef28a66643?auto=format&fit=crop&q=80&w=400', avatar: 'https://images.unsplash.com/photo-1599566150163-29194dcaad36?auto=format&fit=crop&q=80&w=100' },
  { id: '4', title: 'UI/UX Mobile App Design', author: 'Emily Davis', price: 200, image: 'https://images.unsplash.com/photo-1512941937669-90a1b58e7e9c?auto=format&fit=crop&q=80&w=400', avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?auto=format&fit=crop&q=80&w=100' },
];

export default function Home() {
  const { scrollY } = useScroll();
  const yBg = useTransform(scrollY, [0, 500], [0, 100]); // Parallax for backgrounds
  const yContent = useTransform(scrollY, [0, 500], [0, 40]); // Parallax content movement

  const containerVariants: Variants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.08, delayChildren: 0.1, duration: 0.2 }
    }
  };

  const containerVariantsRight: Variants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.08, delayChildren: 0.2, duration: 0.2 }
    }
  };

  const itemVariants: Variants = {
    hidden: { opacity: 0, y: 15 },
    show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 450, damping: 30 } }
  };

  const emphasisVariants: Variants = {
    hidden: { opacity: 0, scale: 0.8 },
    show: { opacity: 1, scale: 1, transition: { type: 'spring', stiffness: 500, damping: 20 } }
  };

  const scrollSectionVariants: Variants = {
    hidden: { opacity: 0, y: 30 },
    show: { 
      opacity: 1, y: 0, 
      transition: { duration: 0.6, ease: 'easeOut', staggerChildren: 0.1 } 
    }
  };

  const scrollCardVariants: Variants = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: 'easeOut' } }
  };

  return (
    <div className="flex flex-col w-full min-h-screen">
      {/* Two-lane Hero Section */}
      <section className="flex flex-col md:flex-row min-h-[50vh] md:min-h-[75vh] relative overflow-hidden">
        {/* Buy Lane */}
        <motion.div 
          className="flex-1 bg-[#FAF7F2] p-12 md:p-24 flex flex-col justify-center border-b md:border-b-0 md:border-r border-border hover:bg-white transition-colors duration-500 group relative overflow-hidden"
        >
          <motion.div style={{ y: yBg }} className="absolute inset-0 bg-[#FAF7F2] group-hover:bg-white transition-colors duration-500 -z-10" />
          
          <motion.div 
            className="max-w-xl z-10"
            variants={containerVariants}
            initial="hidden"
            animate="show"
            style={{ y: yContent }}
          >
            <motion.span variants={itemVariants} className="text-primary font-bold tracking-wider uppercase text-sm mb-4 block">For Buyers</motion.span>
            <motion.h1 variants={itemVariants} className="text-5xl md:text-7xl font-serif text-foreground leading-[1.1] mb-6">
              Hire <motion.span variants={emphasisVariants} className="italic text-primary inline-block origin-left">craft</motion.span>,<br />not just gigs.
            </motion.h1>
            <motion.p variants={itemVariants} className="text-lg text-muted-foreground mb-10 max-w-md">
              Find top-tier talent for your projects. Pay securely and get work delivered on time.
            </motion.p>
            <motion.div variants={itemVariants}>
              <Link to="/browse" className="inline-flex items-center gap-3 bg-foreground text-background px-8 py-4 rounded-full text-lg font-medium shadow-lg hover:shadow-xl hover:scale-[1.02] transition-all duration-150 group/btn">
                Browse Services <ArrowRight className="w-5 h-5 group-hover/btn:translate-x-1 transition-transform duration-150" />
              </Link>
            </motion.div>
          </motion.div>
        </motion.div>

        {/* Swap Lane */}
        <motion.div 
          className="flex-1 bg-[#2C332C] p-12 md:p-24 flex flex-col justify-center group relative overflow-hidden"
        >
          {/* Subtle gradient texture for background */}
          <motion.div 
            style={{ y: yBg }} 
            className="absolute inset-0 -z-10 bg-gradient-to-br from-[#2C332C] to-[#252b25] group-hover:from-[#252b25] group-hover:to-[#1e231e] transition-colors duration-500"
          >
             <motion.div 
                animate={{ backgroundPosition: ['0% 0%', '100% 100%'] }} 
                transition={{ duration: 40, repeat: Infinity, repeatType: 'reverse' }}
                className="absolute inset-0 opacity-20"
                style={{ backgroundImage: 'radial-gradient(circle at center, #A8C5A8 1px, transparent 1px)', backgroundSize: '40px 40px' }}
             />
          </motion.div>

          <motion.div 
            className="max-w-xl relative z-10"
            variants={containerVariantsRight}
            initial="hidden"
            animate="show"
            style={{ y: yContent }}
          >
            <motion.span variants={itemVariants} className="text-secondary font-bold tracking-wider uppercase text-sm mb-4 block">For Creators</motion.span>
            <motion.h1 variants={itemVariants} className="text-5xl md:text-7xl font-serif text-[#FAF7F2] leading-[1.1] mb-6">
              Trade <motion.span variants={emphasisVariants} className="italic text-secondary inline-block origin-left">skills</motion.span>,<br />not money.
            </motion.h1>
            <motion.p variants={itemVariants} className="text-lg text-[#FAF7F2]/70 mb-10 max-w-md">
              Exchange what you know for what you need. Zero fees, just mutual value.
            </motion.p>
            <motion.div variants={itemVariants}>
              <Link to="/swap" className="inline-flex items-center gap-3 bg-secondary text-background px-8 py-4 rounded-full text-lg font-medium shadow-lg hover:shadow-xl hover:scale-[1.03] hover:bg-[#b5d3b5] transition-all duration-150 group/btn">
                Start Swapping <Zap className="w-5 h-5 group-hover/btn:scale-110 group-hover/btn:rotate-[-5deg] group-hover/btn:fill-current transition-transform duration-150" />
              </Link>
            </motion.div>
          </motion.div>
        </motion.div>
      </section>

      {/* Featured Categories */}
      <motion.section 
        className="py-24 px-6 md:px-12 max-w-7xl mx-auto w-full"
        variants={scrollSectionVariants}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, margin: "-100px" }}
      >
        <div className="flex items-end justify-between mb-12">
          <div>
            <h2 className="text-4xl font-serif mb-4">Explore by Category</h2>
            <p className="text-muted-foreground text-lg">Discover the perfect skill for your needs.</p>
          </div>
          <Link to="/browse" className="text-primary font-medium hover:underline hidden md:block">View all categories &rarr;</Link>
        </div>
        
        <div className="grid grid-cols-2 md:grid-cols-5 gap-6">
          {CATEGORIES.map((category) => (
            <motion.div key={category.id} variants={scrollCardVariants}>
              <Link to={`/browse?category=${category.id}`} className="group relative rounded-2xl overflow-hidden aspect-[4/5] block h-full">
                <img src={category.image} alt={category.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent flex items-end p-6">
                  <h3 className="text-white font-medium text-lg leading-tight">{category.name}</h3>
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      </motion.section>

      {/* Featured Services */}
      <motion.section 
        className="py-24 px-6 md:px-12 bg-white w-full border-t border-border"
        variants={scrollSectionVariants}
        initial="hidden"
        whileInView="show"
        viewport={{ once: true, margin: "-100px" }}
      >
        <div className="max-w-7xl mx-auto">
          <h2 className="text-4xl font-serif mb-12">Trending Services</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {SEED_SERVICES.map((service) => (
              <motion.div key={service.id} variants={scrollCardVariants} className="group cursor-pointer">
                <div className="relative rounded-xl overflow-hidden aspect-[4/3] mb-4">
                  <img src={service.image} alt={service.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                </div>
                <div className="flex items-center gap-3 mb-3">
                  <img src={service.avatar} alt={service.author} className="w-6 h-6 rounded-full object-cover" />
                  <span className="text-sm font-medium">{service.author}</span>
                </div>
                <h3 className="font-serif text-xl mb-2 group-hover:text-primary transition-colors line-clamp-2">{service.title}</h3>
                <p className="font-medium text-lg">From ${service.price}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </motion.section>
    </div>
  );
}
